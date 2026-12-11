import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MakeVariantPanel } from './MakeVariantPanel';
import { bankAdminApi } from '@/services/api';

// QB-07: the "Make a variant" panel. All content here is synthetic.
jest.mock('@/services/api', () => ({
  bankAdminApi: { getVariantOptions: jest.fn(), previewVariant: jest.fn(), createVariant: jest.fn() },
}));

const OPTIONS = {
  question_id: 'PHY-0100',
  parameters: { R1: { unit: 'Ω', value: 15, min: 5, max: 100, step: 5 } },
  reason: null,
  targets: [{ scope: 'school', organisation_id: 'org-a' }],
};
const PREVIEW = {
  question_id: 'PHY-9001',
  parent: { question_id: 'PHY-0100', version_seq: 1 },
  content_hash: 'h'.repeat(64),
  changes: [{ path: '/stem', before: 'A 15 Ω resistor.', after: 'A 30 Ω resistor.' }],
  figures: [{ id: 'fig1', caption: 'Figure 1', alt_text: 'A circuit with one resistor.', data_url: 'data:image/svg+xml;base64,PHN2Zy8+' }],
  errors: [],
  warnings: [],
  can_create: true,
};

beforeEach(() => {
  jest.resetAllMocks();
  bankAdminApi.getVariantOptions.mockResolvedValue({ data: OPTIONS });
  bankAdminApi.previewVariant.mockResolvedValue({ data: PREVIEW });
  bankAdminApi.createVariant.mockResolvedValue({ data: { question_id: 'PHY-9001' } });
});

const setValue = (value) => fireEvent.change(screen.getByLabelText(/R1 \(Ω\)/), { target: { value } });

test('previews the new values, then creates exactly what was previewed', async () => {
  render(<MakeVariantPanel versionId="v1" />);
  await screen.findByText('Make a variant');
  expect(screen.queryByTestId('variant-create')).not.toBeInTheDocument();
  setValue('30');
  fireEvent.click(screen.getByTestId('variant-preview-button'));
  expect(await screen.findByText('A 30 Ω resistor.')).toBeInTheDocument();
  expect(screen.getByAltText('A circuit with one resistor.')).toBeInTheDocument();
  expect(bankAdminApi.previewVariant).toHaveBeenCalledWith('v1', { parameters: { R1: 30 }, scope: 'school', organisation_id: 'org-a' });
  fireEvent.click(screen.getByTestId('variant-create'));
  expect(await screen.findByTestId('variant-created')).toHaveTextContent('PHY-9001 saved as a draft');
  expect(bankAdminApi.createVariant).toHaveBeenCalledWith('v1', {
    parameters: { R1: 30 }, scope: 'school', organisation_id: 'org-a', expected_hash: PREVIEW.content_hash,
  });
});

test('changing a value throws the old preview away', async () => {
  render(<MakeVariantPanel versionId="v1" />);
  await screen.findByText('Make a variant');
  setValue('30');
  fireEvent.click(screen.getByTestId('variant-preview-button'));
  await screen.findByTestId('variant-preview');
  setValue('35');
  expect(screen.queryByTestId('variant-preview')).not.toBeInTheDocument();
});

test('shows the server’s reason when the values are refused', async () => {
  bankAdminApi.previewVariant.mockRejectedValue({ response: { data: { detail: 'Change at least one value. [NOTHING_CHANGED]' } } });
  render(<MakeVariantPanel versionId="v1" />);
  await screen.findByText('Make a variant');
  fireEvent.click(screen.getByTestId('variant-preview-button'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Change at least one value.');
});

test('a preview that fails the checks cannot be created', async () => {
  bankAdminApi.previewVariant.mockResolvedValue({ data: { ...PREVIEW, can_create: false, errors: [{ message: 'Something is wrong.' }] } });
  render(<MakeVariantPanel versionId="v1" />);
  await screen.findByText('Make a variant');
  setValue('30');
  fireEvent.click(screen.getByTestId('variant-preview-button'));
  expect(await screen.findByText('Something is wrong.')).toBeInTheDocument();
  expect(screen.getByTestId('variant-create')).toBeDisabled();
});

test('says so when the question has no template', async () => {
  bankAdminApi.getVariantOptions.mockResolvedValue({ data: { ...OPTIONS, parameters: {}, reason: 'Variants cannot be made from it.' } });
  render(<MakeVariantPanel versionId="v1" />);
  expect(await screen.findByTestId('variant-unavailable')).toHaveTextContent('Variants cannot be made');
  expect(screen.queryByTestId('variant-preview-button')).not.toBeInTheDocument();
});

test('is not shown to someone who may not make variants', async () => {
  bankAdminApi.getVariantOptions.mockRejectedValue({ response: { status: 403 } });
  render(<MakeVariantPanel versionId="v1" />);
  await waitFor(() => expect(bankAdminApi.getVariantOptions).toHaveBeenCalled());
  expect(screen.queryByTestId('make-variant')).not.toBeInTheDocument();
});
