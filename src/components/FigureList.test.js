import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import FigureList from './FigureList';

jest.mock('./DiagramRenderer', () => ({ diagram }) => <div data-testid="figure">{diagram.content}</div>);

test('shows every figure with its caption, and can remove one', () => {
  const onRemove = jest.fn();
  render(<FigureList figures={[
    { type: 'image', content: 'a', caption: 'Figure 1' },
    { type: 'table', headers: ['x'], rows: [['1']], caption: 'Table 1' },
  ]} onRemove={onRemove} />);
  expect(screen.getAllByTestId('figure')).toHaveLength(2);
  expect(screen.getByText('Figure 1')).toBeInTheDocument(); // image caption shown
  fireEvent.click(screen.getByText('Remove Table 1'));
  expect(onRemove).toHaveBeenCalledWith(1);
});

test('renders nothing without figures', () => {
  const { container } = render(<FigureList figures={[]} />);
  expect(container).toBeEmptyDOMElement();
});
