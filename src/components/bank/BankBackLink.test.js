import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { BankBackLink, bankHome } from './BankBackLink';

function Here({ name, to }) {
  const navigate = useNavigate();
  return (
    <div>
      <p>{name}</p>
      {to && <button type="button" onClick={() => navigate(to)}>go</button>}
      <BankBackLink fallback="/parent" />
    </div>
  );
}

const routes = (
  <Routes>
    <Route path="/from" element={<Here name="from page" to="/page" />} />
    <Route path="/page" element={<Here name="the page" />} />
    <Route path="/parent" element={<p>parent page</p>} />
  </Routes>
);

test('Back retraces the path the user took', () => {
  render(<MemoryRouter initialEntries={['/from']}>{routes}</MemoryRouter>);
  fireEvent.click(screen.getByText('go'));
  expect(screen.getByText('the page')).toBeTruthy();
  fireEvent.click(screen.getByTestId('bank-back'));
  expect(screen.getByText('from page')).toBeTruthy();
});

test('Back on a page opened directly goes to its parent', () => {
  render(<MemoryRouter initialEntries={['/page']}>{routes}</MemoryRouter>);
  fireEvent.click(screen.getByTestId('bank-back'));
  expect(screen.getByText('parent page')).toBeTruthy();
});

test('each role has its own question bank home', () => {
  expect(bankHome({ role: 'admin' })).toBe('/admin/dashboard?tab=bank');
  expect(bankHome({ role: 'school_admin' })).toBe('/school-admin?tab=bank');
  expect(bankHome({ role: 'teacher' })).toBe('/teacher/bank');
});
