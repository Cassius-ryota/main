# Genius - AI Examination Builder

An intelligent web application that generates AI-powered exam questions from learning materials. Students can upload PowerPoint, Word, PDF, Markdown, and JSON files, organize them in folders, and generate customized exam questions based on difficulty level and question type.

## Features

- **📁 File Management (eIfinder)**: Organize learning modules in a hierarchical folder structure with drag-and-drop support
- **📤 Module Upload**: Upload learning materials in multiple formats:
  - PowerPoint (.ppt, .pptx)
  - Word Documents (.doc, .docx)
  - PDF Files (.pdf)
  - Markdown (.md)
  - JSON (.json)
- **🤖 AI Question Generation**: Generate exam questions using OpenAI's GPT-4 model
- **📝 Multiple Question Types**: 
  - Multiple Choice Questions (MCQ)
  - Open-ended Questions
  - Essay Questions
- **🎯 Difficulty Levels**: Choose between low and high cognitive difficulty
- **✂️ File Operations**: Copy, cut, paste, rename, and delete files and folders
- **⌨️ Keyboard Shortcuts**: Ctrl+C (copy), Ctrl+X (cut), Ctrl+V (paste)
- **📊 Question Filtering**: Filter questions by topic and cognitive level

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v14 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js)
- **OpenAI API Key** - [Get your API key](https://platform.openai.com/api-keys)

## Installation

1. **Clone the repository**
   ```powershell
   git clone https://github.com/Thygove/Genius.git
   cd Genius
   ```

2. **Install dependencies**
   ```powershell
   npm install
   ```

3. **Set up environment variables**
   
   Create a `.env` file in the root directory:
   ```powershell
   cp .env.example .env
   ```
   
   Open `.env` and add your OpenAI API key:
   ```env
   OPENAI_API_KEY=sk-your-api-key-here
   ```

## Running the Application

### Start the server

```powershell
npm start
```

Or for development with auto-reload:

```powershell
npm run dev
```

The server will start on **http://localhost:4000**

### Access the application

Open your web browser and navigate to:

```
http://localhost:4000
```

Or simply open the `Index.html` file in your browser (note: you must have the server running for full functionality).

## Usage Guide

### 1. Upload Learning Modules

- Click the **"Upload"** button in the file manager toolbar
- Select a PowerPoint file (.ppt or .pptx)
- The file will be uploaded to the currently selected folder

### 2. Organize Your Files

- **Create folders**: Click "New Folder" and enter a folder name
- **Navigate**: Click on folders in the tree view or file grid
- **Rename**: Right-click on a file/folder and select "Rename", or select and click the "Rename" button
- **Move files**: Drag and drop files/folders to reorganize
- **Copy/Cut/Paste**: Use context menu or keyboard shortcuts (Ctrl+C, Ctrl+X, Ctrl+V)

### 3. Generate Exam Questions

1. Select a module (PowerPoint file) from the file grid
2. Configure exam settings:
   - **Mode**: Choose "Generate" (Recall mode not yet implemented)
   - **Question Type**: MCQ, Open, or Essay
   - **Difficulty**: Low or High cognitive level
   - **Number of Questions**: Enter desired quantity
3. Click **"Generate Exam"**
4. Review generated questions in the exam area

### 4. Filter and Review Questions

- Use the filter controls to show/hide questions by:
  - Topic
  - Cognitive level (Low/High)
- Review questions and prepare for your exam

## Project Structure

```
Genius/
├── Index.html              # Main application entry point
├── package.json            # Node.js dependencies
├── .env                    # Environment variables (create from .env.example)
├── assets/
│   ├── css/
│   │   └── style.css       # All application styling
│   └── js/
│       └── app.js          # Frontend JavaScript logic
├── data/
│   ├── modules.json        # Uploaded module metadata
│   ├── folders.json        # Folder hierarchy
│   ├── questions.json      # Generated questions cache
│   ├── terms.json          # Terms database
│   ├── uploads/            # Uploaded PowerPoint files
│   ├── generated_questions/ # Generated question storage
│   └── submissions/        # Exam submissions
└── server/
    ├── server.js           # Express server and API routes
    ├── llm.js              # OpenAI integration
    ├── modulesRepo.js      # Module data persistence
    ├── foldersRepo.js      # Folder data persistence
    ├── questionsRepo.js    # Questions data persistence
    ├── termsRepo.js        # Terms data persistence
    └── submissionsRepo.js  # Submissions data persistence
```

## API Endpoints

### Health Check
- `GET /api/health` - Check server status

### Modules
- `GET /api/modules` - Get all modules
- `GET /api/modules/folder/:folderId` - Get modules in specific folder
- `POST /api/modules` - Upload new module
- `PATCH /api/modules/:id` - Rename module
- `PATCH /api/modules/:id/move` - Move module to different folder
- `POST /api/modules/:id/copy` - Copy module
- `DELETE /api/modules/:id` - Delete module

### Folders
- `GET /api/folders` - Get all folders
- `GET /api/folders/tree` - Get folder tree structure
- `GET /api/folders/:id` - Get specific folder
- `GET /api/folders/:id/path` - Get folder breadcrumb path
- `POST /api/folders` - Create new folder
- `PATCH /api/folders/:id` - Rename folder
- `DELETE /api/folders/:id` - Delete folder (if empty)

### Questions
- `POST /api/questions/generate` - Generate questions from module
- `GET /api/questions` - Get all questions
- `POST /api/questions` - Save questions

## Configuration

### OpenAI Settings

The application uses the `gpt-4o-mini` model by default. You can modify the model and parameters in [server/llm.js](server/llm.js):

```javascript
const completion = await openai.chat.completions.create({
  model: "gpt-4o-mini",
  temperature: 0.7,
  // ... other settings
});
```

### Server Port

The default port is `4000`. To change it, modify [server/server.js](server/server.js):

```javascript
const PORT = process.env.PORT || 4000;
```

## Troubleshooting

### Server won't start

- Ensure port 4000 is not in use by another application
- Check that all dependencies are installed: `npm install`
- Verify Node.js version: `node --version` (should be v14+)

### Module upload fails

- Check that the `data/uploads/` directory exists
- Verify file size is reasonable (default limit: 10MB)
- Ensure the file is a valid PowerPoint format (.ppt or .pptx)

### Questions not generating

- Verify your OpenAI API key is correctly set in `.env`
- Check that you have API credits available in your OpenAI account
- Check server console for error messages
- Ensure the module has been uploaded successfully

### File operations not working

- Ensure the server is running
- Check browser console for JavaScript errors
- Verify the `data/folders.json` has a root folder entry

## Technologies Used

- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Backend**: Node.js, Express.js
- **File Upload**: Multer
- **AI Integration**: OpenAI API (GPT-4o-mini)
- **Data Storage**: JSON file-based database
- **PPT Parsing**: OfficeParser

## Contributing

This is a student project. Feel free to fork and enhance!

## License

This project is for educational purposes.

## Author

Thygove

## Repository

[https://github.com/Thygove/Genius](https://github.com/Thygove/Genius)
=======
# main
