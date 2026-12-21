# Assessment builder: create flow and question sources (#360, #378)

Page: `src/pages/EnhancedAssessmentBuilderPage.js`. Components: `src/components/EnhancedAssessmentBuilder/`.

## The flow

1. **What kind of assessment?** `AssessmentModeSelector.js` shows three types, described by purpose: Formative, Summative, GCSE Structured. A whole past paper is a shortcut under the cards ("Import a full paper"). It sets mode `OCR_GENERATED_GCSE_PAST_PAPER` and keeps its own workflow (`OCRUploadStep`, `OCRExtractionReview`).
2. **Assessment details** (unchanged).
3. **Where do the questions come from?** `QuestionSourcePicker.js`:
   - with no questions, four large tiles (`variant="start"`);
   - after that, the same sources as an "Add more" row (`variant="add"`).

   Teachers can mix sources in one assessment.

## Sources

| Source | Opens | Adds questions through |
|---|---|---|
| Upload a file | `ImportFromFile.js` (modal) | `handleImportFromFile` |
| Generate with AI | `AIBulkGenerator.js` (modal) | `handleAIBulkGenerate` |
| Question bank | `QuestionBankPicker.js` (modal) | `handleAddFromBank` |
| Write my own | a blank question | `addQuestion` |

All of them append through one function, `appendQuestions`, which numbers the new questions on from the existing ones.

A tile only shows when its handler is passed and `isSourceAvailable(source, mode)` allows it. Today the bank is hidden in GCSE Structured, because bank questions lose their parts until backend #393 lands. To add a source: add it to `SOURCES` in `QuestionSourcePicker.js`, pass its handler from the page, and append through `appendQuestions`.

## Step counter (#181)

Step counting lives in `src/lib/builder-steps.js`. The past-paper route has four steps (type, details, upload, review/edit) and every other route three. The header text and the progress bar both use it, so they always agree. Tests: `src/lib/builder-steps.test.js`.

## Upload a file

`ImportFromFile.js` posts the file to `POST /api/teacher/imports/extract` (`teacherApi.importExtract`), shows every question with all its figures, mark scheme and warnings, and adds only the questions the teacher approves. They're stamped `review: { status: 'approved', approvedAt }`.

- Word files hold questions and mark scheme together. PDFs can have a separate mark-scheme PDF, which the backend checks is from the same paper.
- For Summative, the backend's fit checker may offer "Split into single questions". The screen re-reads with `split_parts=true`.
- **Switch:** the Upload tile is hidden unless `REACT_APP_IMPORTS_ENABLED=true`. Turn it on only once the backend import endpoint is deployed.

## Figures

A question can have several figures: `stimuli` on the question and `partStimuli` on each part. The single fields `stimulusBlock` and `partStimulus` always hold the first, for older code. Always go through `src/lib/figures.js` (`getFigures`, `getPartFigures`, `removeFigure`, `removePartFigure`, `addFigure`) so the list and the single field stay in step. Render with `src/components/FigureList.js`. (Figures helpers: PR #438.)

## Tests

`npm test` (craco). The fix that makes it run is PR #436. Tests for this area:
- `QuestionSourcePicker.test.js`
- `ImportFromFile.test.js`
- `src/lib/figures.test.js`
- `src/components/FigureList.test.js`
