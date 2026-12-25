import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import QuestionSourcePicker, { isSourceAvailable } from './QuestionSourcePicker';
import AssessmentModeSelector, { PAST_PAPER_MODE } from './AssessmentModeSelector';

const handlers = () => ({ onGenerate: jest.fn(), onBank: jest.fn(), onBlueaiBank: jest.fn(), onWrite: jest.fn() });

describe('QuestionSourcePicker', () => {
  test('start view offers each working source and calls its handler', () => {
    const h = handlers();
    render(<QuestionSourcePicker assessmentMode="SUMMATIVE_MULTI_QUESTION" {...h} />);
    expect(screen.getByText('Where do the questions come from?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Generate with AI'));
    fireEvent.click(screen.getByText('My saved questions'));
    fireEvent.click(screen.getByText('BlueAI bank'));
    fireEvent.click(screen.getByText('Write my own'));
    expect(h.onGenerate).toHaveBeenCalled();
    expect(h.onBank).toHaveBeenCalled();
    expect(h.onBlueaiBank).toHaveBeenCalled();
    expect(h.onWrite).toHaveBeenCalled();
  });

  test('upload only shows when a handler is passed', () => {
    const { rerender } = render(<QuestionSourcePicker assessmentMode="SUMMATIVE_MULTI_QUESTION" {...handlers()} />);
    expect(screen.queryByText('Upload a file')).not.toBeInTheDocument();
    rerender(<QuestionSourcePicker assessmentMode="SUMMATIVE_MULTI_QUESTION" {...handlers()} onUpload={jest.fn()} />);
    expect(screen.getByText('Upload a file')).toBeInTheDocument();
  });

  test('saved questions hidden for GCSE Structured until they keep their parts', () => {
    render(<QuestionSourcePicker assessmentMode="EXAM_STRUCTURED_GCSE_STYLE" {...handlers()} />);
    expect(screen.queryByText('My saved questions')).not.toBeInTheDocument();
    expect(isSourceAvailable('bank', 'FORMATIVE_SINGLE_LONG_RESPONSE')).toBe(true);
  });

  test('BlueAI bank shows in GCSE Structured and Summative, not Formative', () => {
    const { rerender } = render(<QuestionSourcePicker assessmentMode="EXAM_STRUCTURED_GCSE_STYLE" {...handlers()} />);
    expect(screen.getByText('BlueAI bank')).toBeInTheDocument();
    rerender(<QuestionSourcePicker assessmentMode="SUMMATIVE_MULTI_QUESTION" {...handlers()} />);
    expect(screen.getByText('BlueAI bank')).toBeInTheDocument();
    rerender(<QuestionSourcePicker assessmentMode="FORMATIVE_SINGLE_LONG_RESPONSE" {...handlers()} />);
    expect(screen.queryByText('BlueAI bank')).not.toBeInTheDocument();
  });

  test('add-more row can disable writing with a reason', () => {
    const h = handlers();
    render(<QuestionSourcePicker assessmentMode="FORMATIVE_SINGLE_LONG_RESPONSE" variant="add" {...h}
      writeDisabledReason="Formative assessments hold up to 10 questions" />);
    const write = screen.getByText('Write a question').closest('button');
    expect(write).toBeDisabled();
    expect(write).toHaveAttribute('title', 'Formative assessments hold up to 10 questions');
    expect(screen.getByText(/Generate with AI/).closest('button')).not.toBeDisabled();
  });
});

describe('AssessmentModeSelector', () => {
  test('shows three types and the past-paper shortcut', () => {
    const onModeChange = jest.fn();
    render(<AssessmentModeSelector selectedMode="" onModeChange={onModeChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByText(/1-5 structured questions/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Summative'));
    expect(onModeChange).toHaveBeenCalledWith('SUMMATIVE_MULTI_QUESTION');
    fireEvent.click(screen.getByText(/Import a full paper/));
    expect(onModeChange).toHaveBeenCalledWith(PAST_PAPER_MODE);
  });

  test('#180: the past-paper shortcut starts that route when the page supports it', () => {
    const onModeChange = jest.fn();
    const onImportPaper = jest.fn();
    render(<AssessmentModeSelector selectedMode="" onModeChange={onModeChange} onImportPaper={onImportPaper} />);
    fireEvent.click(screen.getByText(/Import a full paper/));
    expect(onImportPaper).toHaveBeenCalledTimes(1);
    expect(onModeChange).not.toHaveBeenCalled();
  });

  test('marks the selected type', () => {
    render(<AssessmentModeSelector selectedMode="EXAM_STRUCTURED_GCSE_STYLE" onModeChange={() => {}} />);
    expect(screen.getByRole('radio', { name: /GCSE Structured/ })).toHaveAttribute('aria-checked', 'true');
  });
});
