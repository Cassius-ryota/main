# File Format Support Documentation

## Overview
The AI Examination Builder now supports multiple file formats for uploading learning modules. Previously, only PowerPoint files were supported. The application now automatically detects file types and uses the appropriate text extraction method.

## Supported File Formats

### 1. **PowerPoint Files** (.ppt, .pptx, .pptm, .potx, .pot, .odp)
- **Extractor**: `extractTextFromPPT()`
- **Library**: `officeparser`
- **Description**: Extracts all text content from PowerPoint slides

### 2. **Word Documents** (.doc, .docx, .docm, .rtf)
- **Extractor**: `extractTextFromWord()`
- **Library**: `officeparser`
- **Description**: Extracts all text content from Word documents

### 3. **PDF Files** (.pdf)
- **Extractor**: `extractTextFromPDF()`
- **Library**: `pdf-parse` + `pdfjs-dist`
- **Description**: Extracts text from all PDF pages

### 4. **Markdown Files** (.md, .markdown)
- **Extractor**: `extractTextFromMarkdown()`
- **Library**: Node.js `fs/promises`
- **Description**: Reads markdown content as plain text (preserves markdown formatting)

### 5. **JSON Files** (.json)
- **Extractor**: `extractTextFromJSON()`
- **Library**: Node.js `fs/promises`
- **Description**: 
  - Extracts text from common content fields: `content`, `text`, `description`, `title`, `name`, `body`, `message`, `notes`
  - Intelligently flattens JSON structure (up to 3 levels deep)
  - Falls back to prettified JSON if no text fields found

## Implementation Details

### Backend Changes

#### 1. **server/server.js**
```javascript
// Updated allowedExts to include new file types
const allowedExts = new Set([
    ".ppt", ".pptx", ".pptm", ".potx", ".pot", ".odp",
    ".doc", ".docx", ".docm", ".rtf",
    ".pdf",
    ".xls", ".xlsx", ".xlsm", ".csv",
    ".md", ".markdown",
    ".json"
]);
```

#### 2. **server/llm.js**
New functions added:
- `extractTextFromPDF(filePath)` - Parses PDF files using pdf-parse library
- `extractTextFromMarkdown(filePath)` - Reads markdown files as plain text
- `extractTextFromJSON(filePath)` - Intelligently extracts text from JSON structure
- `extractTextFromWord(filePath)` - Handles Word documents via officeparser
- `extractTextFromFile(filePath)` - **Auto-detection dispatcher** that routes to the correct extractor based on file extension

Updated `processModuleAndGenerateQuestions()` to use the new dispatcher instead of just `extractTextFromPPT()`.

### Frontend Changes

#### 1. **Index.html**
Updated file input accept attribute:
```html
<input type="file" id="eifinder-file-input" 
    accept=".ppt,.pptx,.doc,.docx,.pdf,.md,.markdown,.json" 
    multiple style="display: none;" />
```

#### 2. **assets/js/app.js**
- Updated file name replacement regex to handle new extensions
- Updated drag-drop validation to accept all supported formats
- Updated alert message to reflect supported file types

### Documentation Updates

#### 1. **README.md**
- Updated features section to list all supported file formats
- Changed description from "PowerPoint learning modules" to "learning materials"
- Listed supported formats with file extensions

## Dependencies

### New Dependencies Installed
```json
{
  "pdf-parse": "^2.4.5",
  "pdfjs-dist": "latest"
}
```

### Existing Dependencies Used
- `officeparser`: ^5.2.2 (for PPT and Word documents)
- `express`: ^5.1.0 (web server)
- `multer`: ^2.0.2 (file upload handling)
- `openai`: ^6.9.0 (LLM integration)

## Installation

### Step 1: Install Dependencies
```bash
npm install pdf-parse pdfjs-dist
```

### Step 2: Verify Installation
```bash
npm list pdf-parse pdfjs-dist
```

## Usage Flow

1. **User uploads file** → Frontend accepts .ppt, .pptx, .doc, .docx, .pdf, .md, or .json
2. **File stored** → Multer saves to `/data/uploads/` with timestamp prefix
3. **Module created** → Metadata stored in `/data/modules.json`
4. **User generates questions** → `processModuleAndGenerateQuestions()` called
5. **Auto-detect type** → `extractTextFromFile()` determines file type by extension
6. **Extract text** → Calls appropriate extractor function
7. **AI generates questions** → OpenAI generates questions based on extracted content

## Error Handling

Each extraction function includes:
- ✅ Try-catch blocks for error handling
- ✅ Logging of extraction process (console.log with function prefix like [PDF], [MD], [JSON])
- ✅ User-friendly error messages
- ✅ Fallback messages if no content extracted

Example error log:
```
[PDF] Extracting text from PDF file: /path/to/file.pdf
[PDF] Successfully extracted 5234 characters from PDF (12 pages)
```

## Testing

To test the new functionality:

1. **PowerPoint**: Upload existing .pptx file - should work as before
2. **Word**: Upload a .docx file - text should be extracted correctly
3. **PDF**: Upload a .pdf file (with text, not image-based) - text should be extracted
4. **Markdown**: Upload a .md file - content should be extracted
5. **JSON**: Upload a JSON file with content fields - text should be intelligently extracted

## API Endpoint

The `/api/questions/generate` endpoint now supports all file types:

```bash
POST /api/questions/generate
Content-Type: application/json

{
  "moduleId": "mod_1772543215598",
  "questionType": "mcq",
  "difficulty": "high",
  "count": 5
}
```

The server automatically handles the file type extraction based on the stored file's extension.

## Troubleshooting

### Issue: PDF text extraction returns empty
- **Cause**: PDF is image-based (scanned document)
- **Solution**: Use OCR tools to convert image-based PDFs to searchable PDFs first

### Issue: JSON extraction not getting desired content
- **Cause**: Content is in unusual field names
- **Solution**: Use fields named: `content`, `text`, `description`, `title`, `name`, `body`, `message`, or `notes`
- **Alternative**: Structure returned as prettified JSON if no text fields found

### Issue: Markdown not extracting as expected
- **Cause**: Markdown formatting not preserved as regular text
- **Solution**: Markdown content is extracted as-is; remove markdown syntax if needed

## Future Enhancements

Potential additions:
- 📊 Excel/CSV file support (extract data from sheets)
- 🎓 EPUB e-book support
- 📑 DOCX table extraction
- 🔍 OCR for image-based PDFs
- 🌐 Web URL content extraction
