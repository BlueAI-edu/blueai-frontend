import { useState } from 'react';
import FileInputBox from '@/components/FileInputBox';

function QuestionUpload({ onBack }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState(null);

  const handleFileSelect = (file) => {
    if (!file) return;

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      setFileError('Only PDF files are accepted.');
      setSelectedFile(null);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setFileError('The PDF exceeds the 50 MB limit. Please select a smaller file.');
      setSelectedFile(null);
      return;
    }

    setFileError(null);
    setSelectedFile(file);
  };

  const removeFile = () => {
    setSelectedFile(null);
    setFileError(null);
  };

  return (
    <div className="bg-white rounded-lg shadow p-6 space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          Upload Assessment Questions
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Upload a PDF containing the questions you want to include in this assessment.
        </p>
      </div>

      <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
        <p className="text-sm text-blue-800">
          <strong>Supported format:</strong> PDF only
        </p>
        <p className="text-sm text-blue-700 mt-1">
          Maximum file size: 50 MB
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Question document
        </label>

        <FileInputBox
          fileType={['.pdf']}
          onFileSelect={handleFileSelect}
          selectedFileName={selectedFile?.name}
        />

        {fileError && (
          <p className="mt-2 text-sm text-red-600">{fileError}</p>
        )}
      </div>

      {selectedFile && (
        <div className="flex items-center justify-between rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <span className="text-xs font-bold">PDF</span>
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-gray-900">
                {selectedFile.name}
              </p>
              <p className="text-xs text-gray-500">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={removeFile}
            className="ml-3 shrink-0 text-sm font-medium text-red-600 hover:text-red-700"
          >
            Remove
          </button>
        </div>
      )}

      <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-5">
        <div className="flex items-start gap-3">
          <span className="text-xl">✨</span>
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Question extraction
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Once connected, your PDF will be processed and its questions
              will be extracted for you to review and edit before adding them
              to your assessment.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 border-t pt-5">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          ← Back to question options
        </button>

        <button
          type="button"
          disabled={!selectedFile}
          title="PDF extraction will be connected in a later implementation."
          className="px-6 py-2 rounded-lg bg-blue-600 text-white font-medium opacity-50 cursor-not-allowed"
        >
          Upload and Extract Questions
        </button>
      </div>

      <p className="text-xs text-gray-400 text-right">
        PDF extraction is not connected yet.
      </p>
    </div>
  );
}

export default QuestionUpload;
