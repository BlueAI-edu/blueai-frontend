/**
 * QB-09 §6: a teacher's label on a question. Teachers see it in results and progress; students see nothing, and
 * it changes neither the question nor its marking. "Follow-up" is set by Set follow-up and shown, not chosen here.
 */
export function QuestionRoleControl({ question, index, onChange }) {
  if (question.role === 'follow_up') {
    return <p className="mb-1 text-xs font-medium text-purple-700" data-testid={`role-${index}`}>Follow-up question</p>;
  }
  return (
    <label className="mb-1 flex items-center gap-2 text-xs text-gray-600" data-testid={`role-${index}`}>
      <input
        type="checkbox"
        checked={question.role === 'retrieval'}
        onChange={(e) => onChange(index, { ...question, role: e.target.checked ? 'retrieval' : null })}
      />
      Retrieval practice (an earlier topic). Shown to you here and in Progress; students see no difference.
    </label>
  );
}

export default QuestionRoleControl;
