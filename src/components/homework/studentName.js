export function studentName(s) {
  if (!s) return '';
  const first = s.preferred_name || s.first_name || '';
  return `${first} ${s.last_name || ''}`.trim() || s.email || '';
}

export default studentName;
