import React, { useState } from 'react';
import { teacherApi } from '@/services/api';

const MAX_MISCONCEPTIONS = 20;

export const MisconceptionsEditor = ({
  value = [],
  onChange,
  question,
  assessmentContext = {},
}) => {
  const [suggestions, setSuggestions] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const misconceptions = Array.isArray(value) ? value : [];
  const normalise = (text) => text.trim().toLowerCase();

  const acceptedSet = new Set(
    misconceptions
      .filter((item) => typeof item === 'string' && item.trim())
      .map(normalise)
  );
  const remainingSlots = Math.max(0, MAX_MISCONCEPTIONS - acceptedSet.size);

  const updateMisconception = (index, text) => {
    const updated = [...misconceptions];
    updated[index] = text;
    onChange(updated);
  };

  const addMisconception = () => {
    if (misconceptions.length >= MAX_MISCONCEPTIONS) return;
    onChange([...misconceptions, '']);
  };

  const removeMisconception = (index) => {
    onChange(misconceptions.filter((_, i) => i !== index));
  };

  const generateSuggestions = async () => {
    if (remainingSlots <= 0) return;
    setIsGenerating(true);
    setError('');
    setSuggestions([]);
    try {
      const response = await teacherApi.suggestMisconceptions({
        assessmentContext,
        question,
        existingMistakes: misconceptions,
      });
      setSuggestions(
        Array.isArray(response.data?.suggestions) ? response.data.suggestions : []
      );
    } catch (err) {
      console.error('Misconception suggestion failed:', err);
      setError(
        err.response?.data?.detail || 'Unable to generate suggestions. Please try again.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const acceptSuggestion = (index) => {
    const suggestion = suggestions[index]?.trim();
    if (!suggestion || remainingSlots <= 0) return;
    const duplicate = misconceptions.some(
      (item) => typeof item === 'string' && normalise(item) === normalise(suggestion)
    );
    if (!duplicate) onChange([...misconceptions, suggestion]);
    setSuggestions((prev) => prev.filter((_, i) => i !== index));
  };

  const acceptAllSuggestions = () => {
    const accepted = [];
    const seen = new Set(acceptedSet);
    for (const suggestion of suggestions) {
      const text = suggestion.trim();
      const key = normalise(text);
      if (!text || seen.has(key)) continue;
      seen.add(key);
      accepted.push(text);
      if (accepted.length >= remainingSlots) break;
    }
    if (accepted.length > 0) onChange([...misconceptions, ...accepted]);
    setSuggestions([]);
  };

  return (
    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-amber-900">
            Common misconceptions and mistakes (optional)
          </h4>
          <p className="text-sm text-amber-700">
            Record misconceptions and mistakes students may demonstrate when answering
            this question.
          </p>
        </div>
        <span className="text-sm font-medium text-amber-800">
          {acceptedSet.size}/{MAX_MISCONCEPTIONS}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {misconceptions.map((misconception, index) => (
          <div key={index} className="flex items-start gap-2">
            <input
              type="text"
              value={misconception}
              onChange={(e) => updateMisconception(index, e.target.value)}
              placeholder="Describe a common student misconception or mistake..."
              className="flex-1 rounded-md border border-amber-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => removeMisconception(index)}
              className="rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-100"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addMisconception}
          disabled={misconceptions.length >= MAX_MISCONCEPTIONS}
          className="rounded-md border border-amber-400 px-3 py-2 text-sm font-medium text-amber-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Add manually
        </button>
        <button
          type="button"
          onClick={generateSuggestions}
          disabled={isGenerating || remainingSlots <= 0}
          className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isGenerating ? 'Generating...' : 'Suggest with AI'}
        </button>
      </div>

      {remainingSlots <= 0 && (
        <p className="mt-2 text-sm text-amber-800">
          You have reached the maximum of {MAX_MISCONCEPTIONS} misconceptions.
        </p>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {suggestions.length > 0 && (
        <div className="mt-5 rounded-lg border border-blue-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-semibold text-gray-900">AI Suggestions</h5>
              <p className="text-xs text-gray-500">
                Review and edit suggestions before accepting them.
              </p>
            </div>
            <button
              type="button"
              onClick={acceptAllSuggestions}
              disabled={remainingSlots <= 0}
              className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Accept all
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {suggestions.map((suggestion, index) => (
              <div key={index} className="rounded-md border border-gray-200 p-3">
                <textarea
                  value={suggestion}
                  onChange={(e) => {
                    const updated = [...suggestions];
                    updated[index] = e.target.value;
                    setSuggestions(updated);
                  }}
                  rows={2}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSuggestions((prev) => prev.filter((_, i) => i !== index))}
                    className="rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => acceptSuggestion(index)}
                    disabled={!suggestion.trim() || remainingSlots <= 0}
                    className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    Accept
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MisconceptionsEditor;