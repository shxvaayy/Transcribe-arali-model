#!/usr/bin/env python3
"""
Whisper Transcription Script
Transcribes audio segment using OpenAI Whisper
"""

import sys
import json
import whisper

def transcribe_segment(audio_path, start_time, end_time):
    """Transcribe a specific segment of audio"""
    try:
        # Load Whisper model (base model for good balance of speed/accuracy)
        model = whisper.load_model("base")
        
        # Load audio
        audio = whisper.load_audio(audio_path)
        
        # Extract segment (Whisper works on full audio, we'll filter results)
        # For now, transcribe full audio and filter by timestamps
        result = model.transcribe(audio_path)
        
        # Find text in the specified time range
        segment_text = ""
        for segment in result["segments"]:
            if segment["start"] >= start_time and segment["end"] <= end_time:
                segment_text += segment["text"] + " "
        
        # If no segments found, use full transcription
        if not segment_text.strip():
            segment_text = result["text"]
        
        # Output transcription
        print(json.dumps({"text": segment_text.strip()}))
        
    except Exception as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(json.dumps({"error": "Usage: python transcribe.py <audio_path> <start_time> <end_time>"}), file=sys.stderr)
        sys.exit(1)
    
    audio_path = sys.argv[1]
    start_time = float(sys.argv[2])
    end_time = float(sys.argv[3])
    
    transcribe_segment(audio_path, start_time, end_time)

