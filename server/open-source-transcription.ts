/**
 * Open Source Transcription Service
 * 
 * Uses PyAnnote for speaker diarization and Whisper for transcription
 * No API dependency - runs locally
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const execAsync = promisify(exec);

export interface SpeakerSegment {
  speaker: string; // Speaker label (e.g., "SPEAKER_00", "SPEAKER_01")
  speakerName?: string; // Actual name (e.g., "Akshat", "Shivay")
  text: string;
  start: number; // Start time in milliseconds
  end: number; // End time in milliseconds
  confidence: number;
}

export interface TranscriptionResult {
  segments: SpeakerSegment[];
  fullText: string;
  language?: string;
  duration?: number;
}

/**
 * Check if Python and required packages are installed
 */
async function checkPythonSetup(): Promise<boolean> {
  try {
    // Check Python
    await execAsync('python3 --version');
    
    // Check if pyannote.audio is installed
    try {
      await execAsync('python3 -c "import pyannote.audio"');
    } catch {
      console.warn('⚠️  pyannote.audio not installed. Run: pip install pyannote.audio');
      return false;
    }
    
    // Check if whisper is installed
    try {
      await execAsync('python3 -c "import whisper"');
    } catch {
      console.warn('⚠️  whisper not installed. Run: pip install openai-whisper');
      return false;
    }
    
    return true;
  } catch (error) {
    console.error('❌ Python not found. Please install Python 3.8+');
    return false;
  }
}

/**
 * Convert audio to WAV format (required for PyAnnote)
 */
async function convertToWav(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Use ffmpeg command line instead of fluent-ffmpeg for better compatibility
    const command = `ffmpeg -i "${inputPath}" -ar 16000 -ac 1 -f wav "${outputPath}" -y`;
    exec(command, (error) => {
      if (error) {
        reject(new Error(`FFmpeg conversion failed: ${error.message}`));
      } else {
        resolve();
      }
    });
  });
}

/**
 * Run PyAnnote speaker diarization
 */
async function runPyAnnoteDiarization(audioPath: string): Promise<Array<{ speaker: string; start: number; end: number }>> {
  const scriptPath = path.join(process.cwd(), 'scripts', 'diarize.py');
  
  // Create scripts directory if it doesn't exist
  const scriptsDir = path.dirname(scriptPath);
  if (!fs.existsSync(scriptsDir)) {
    fs.mkdirSync(scriptsDir, { recursive: true });
  }
  
  return new Promise((resolve, reject) => {
    const { spawn } = require('child_process');
    const pythonProcess = spawn('python3', [scriptPath, audioPath]);
    
    const segments: Array<{ speaker: string; start: number; end: number }> = [];
    let errorOutput = '';
    
    pythonProcess.stdout.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter((line: string) => line.trim());
      for (const line of lines) {
        try {
          const message = JSON.parse(line);
          if (message.segment) {
            segments.push({
              speaker: message.segment.speaker,
              start: message.segment.start * 1000, // Convert to milliseconds
              end: message.segment.end * 1000
            });
          }
        } catch (e) {
          // Skip invalid JSON lines
        }
      }
    });
    
    pythonProcess.stderr.on('data', (data: Buffer) => {
      errorOutput += data.toString();
    });
    
    pythonProcess.on('close', (code: number) => {
      if (code !== 0) {
        reject(new Error(`Python script failed: ${errorOutput || 'Unknown error'}`));
      } else {
        resolve(segments);
      }
    });
  });
}

/**
 * Run Whisper transcription on audio segment
 */
async function runWhisperTranscription(audioPath: string, start: number, end: number): Promise<string> {
  const scriptPath = path.join(process.cwd(), 'scripts', 'transcribe.py');
  
  return new Promise((resolve, reject) => {
    const { spawn } = require('child_process');
    const pythonProcess = spawn('python3', [scriptPath, audioPath, start.toString(), end.toString()]);
    
    let text = '';
    let errorOutput = '';
    
    pythonProcess.stdout.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter((line: string) => line.trim());
      for (const line of lines) {
        try {
          const message = JSON.parse(line);
          if (message.text) {
            text = message.text;
          }
        } catch (e) {
          // Skip invalid JSON lines
        }
      }
    });
    
    pythonProcess.stderr.on('data', (data: Buffer) => {
      errorOutput += data.toString();
    });
    
    pythonProcess.on('close', (code: number) => {
      if (code !== 0) {
        reject(new Error(`Whisper transcription failed: ${errorOutput || 'Unknown error'}`));
      } else {
        resolve(text);
      }
    });
  });
}

/**
 * Main transcription function using PyAnnote + Whisper
 */
export async function transcribeAudioOpenSource(
  audioBuffer: Buffer,
  filename: string
): Promise<TranscriptionResult> {
  // Check Python setup
  const isSetup = await checkPythonSetup();
  if (!isSetup) {
    throw new Error('Python setup incomplete. Please install required packages: pip install pyannote.audio openai-whisper');
  }
  
  // Create temp directory
  const tempDir = path.join(process.cwd(), 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }
  
  const tempAudioPath = path.join(tempDir, filename);
  const tempWavPath = path.join(tempDir, `${path.parse(filename).name}.wav`);
  
  try {
    // Save audio buffer to file
    fs.writeFileSync(tempAudioPath, audioBuffer);
    
    // Convert to WAV if needed
    let finalWavPath = tempWavPath;
    if (!filename.toLowerCase().endsWith('.wav')) {
      await convertToWav(tempAudioPath, tempWavPath);
      finalWavPath = tempWavPath;
    } else {
      finalWavPath = tempAudioPath;
    }
    
    console.log('🔄 Running PyAnnote speaker diarization...');
    // Run speaker diarization
    const diarizationSegments = await runPyAnnoteDiarization(finalWavPath);
    
    console.log(`✅ Found ${diarizationSegments.length} speaker segments`);
    console.log('🔄 Running Whisper transcription...');
    
    // Transcribe each segment
    const segments: SpeakerSegment[] = [];
    let fullText = '';
    
    for (const diarSegment of diarizationSegments) {
      const text = await runWhisperTranscription(
        finalWavPath,
        diarSegment.start / 1000, // Convert back to seconds
        diarSegment.end / 1000
      );
      
      if (text.trim()) {
        segments.push({
          speaker: diarSegment.speaker,
          text: text.trim(),
          start: diarSegment.start,
          end: diarSegment.end,
          confidence: 0.9 // Whisper doesn't provide confidence, use default
        });
        
        fullText += text.trim() + ' ';
      }
    }
    
    // Clean up temp files
    try {
      if (fs.existsSync(tempAudioPath)) fs.unlinkSync(tempAudioPath);
      if (fs.existsSync(finalWavPath) && finalWavPath !== tempAudioPath) fs.unlinkSync(finalWavPath);
    } catch (cleanupError) {
      console.warn('⚠️  Could not clean up temp files:', cleanupError);
    }
    
    return {
      segments,
      fullText: fullText.trim(),
      language: 'en', // Whisper can detect, but keeping simple for now
      duration: segments.length > 0 ? segments[segments.length - 1].end : 0
    };
    
  } catch (error: any) {
    // Clean up on error
    try {
      if (fs.existsSync(tempAudioPath)) fs.unlinkSync(tempAudioPath);
      const finalWavPath = path.join(tempDir, `${path.parse(filename).name}.wav`);
      if (fs.existsSync(finalWavPath) && finalWavPath !== tempAudioPath) fs.unlinkSync(finalWavPath);
    } catch {}
    
    throw new Error(`Open source transcription failed: ${error.message}`);
  }
}

/**
 * Identify speakers by mapping labels to names (same as before)
 */
export function identifySpeakers(
  segments: SpeakerSegment[],
  speakerNames?: string[] | { [speakerLabel: string]: string }
): SpeakerSegment[] {
  if (!speakerNames || segments.length === 0) {
    return segments;
  }

  // If speakerNames is an array, map sequentially
  if (Array.isArray(speakerNames)) {
    const speakerMap: { [key: string]: string } = {};
    const uniqueSpeakers = [...new Set(segments.map(s => s.speaker))].sort();
    
    uniqueSpeakers.forEach((speakerLabel, index) => {
      if (index < speakerNames.length) {
        speakerMap[speakerLabel] = speakerNames[index];
      }
    });

    return segments.map(segment => ({
      ...segment,
      speakerName: speakerMap[segment.speaker] || segment.speaker,
    }));
  } else {
    // If speakerNames is an object mapping speaker labels to names
    return segments.map(segment => ({
      ...segment,
      speakerName: speakerNames[segment.speaker] || segment.speaker,
    }));
  }
}

/**
 * Format transcript as turn-by-turn text with speaker names
 */
export function formatTranscript(segments: SpeakerSegment[]): string {
  return segments
    .map(segment => {
      const speakerName = segment.speakerName || segment.speaker;
      return `${speakerName}: ${segment.text}`;
    })
    .join('\n\n');
}

/**
 * Get speaker statistics
 */
export function getSpeakerStats(segments: SpeakerSegment[]): {
  [speakerName: string]: {
    segments: number;
    totalWords: number;
    totalTime: number; // milliseconds
  }
} {
  const stats: { [key: string]: { segments: number; totalWords: number; totalTime: number } } = {};

  segments.forEach(segment => {
    const speakerName = segment.speakerName || segment.speaker;
    if (!stats[speakerName]) {
      stats[speakerName] = { segments: 0, totalWords: 0, totalTime: 0 };
    }

    stats[speakerName].segments += 1;
    stats[speakerName].totalWords += segment.text.split(/\s+/).length;
    stats[speakerName].totalTime += (segment.end - segment.start);
  });

  return stats;
}

