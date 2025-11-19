# Open Source Models Setup Guide

## Prerequisites

1. **Python 3.8+** installed
2. **FFmpeg** installed (for audio processing)
3. **pip** (Python package manager)

## Installation Steps

### 1. Install Python Dependencies

```bash
pip install -r requirements.txt
```

Or install individually:

```bash
pip install pyannote.audio openai-whisper torch torchaudio
```

### 2. Install FFmpeg

**macOS:**
```bash
brew install ffmpeg
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt-get update
sudo apt-get install ffmpeg
```

**Windows:**
Download from https://ffmpeg.org/download.html

### 3. Download Models (First Time)

Models will be automatically downloaded on first use:
- PyAnnote speaker diarization model (~500MB)
- Whisper base model (~150MB)

**Total download:** ~650MB

### 4. Verify Installation

```bash
python3 -c "import pyannote.audio; print('PyAnnote OK')"
python3 -c "import whisper; print('Whisper OK')"
```

## Usage

### Enable Open Source Mode

**Option 1: Environment Variable**
```bash
export USE_OPEN_SOURCE=true
npm run dev
```

**Option 2: UI Toggle**
- Check "Use Open Source Models" checkbox in the web interface

**Option 3: API Request**
```bash
curl -X POST http://localhost:3001/api/transcribe \
  -F "audio=@recording.mp3" \
  -F "useOpenSource=true"
```

## Performance Notes

- **First run:** Slower (models download)
- **Subsequent runs:** Faster (models cached)
- **CPU only:** ~2-5x slower than API
- **With GPU:** Similar speed to API

## Troubleshooting

**Error: "Python not found"**
- Install Python 3.8+ from python.org

**Error: "pyannote.audio not installed"**
- Run: `pip install pyannote.audio`

**Error: "whisper not installed"**
- Run: `pip install openai-whisper`

**Error: "FFmpeg not found"**
- Install FFmpeg (see step 2)

**Slow performance:**
- Consider using GPU (CUDA) for faster processing
- Use smaller Whisper model: `base` (default) or `small`

## Model Sizes

| Model | Size | Speed | Accuracy |
|-------|------|-------|----------|
| Whisper tiny | 75MB | Fastest | Good |
| Whisper base | 150MB | Fast | Very Good |
| Whisper small | 500MB | Medium | Excellent |
| Whisper medium | 1.5GB | Slow | Best |

Default: `base` (good balance)

