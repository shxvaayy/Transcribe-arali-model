#!/usr/bin/env python3
"""
PyAnnote Speaker Diarization Script
Extracts speaker segments from audio file
"""

import sys
import json
from pyannote.audio import Pipeline

def diarize_audio(audio_path):
    """Run speaker diarization on audio file"""
    try:
        # Load pre-trained speaker diarization pipeline
        # Using pyannote/speaker-diarization-3.1 model
        pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=None  # For public models, no token needed
        )
        
        # Run diarization
        diarization = pipeline(audio_path)
        
        # Extract segments
        segments = []
        for turn, _, speaker in diarization.itertracks(yield_label=True):
            segments.append({
                "speaker": speaker,
                "start": turn.start,
                "end": turn.end
            })
        
        # Output segments as JSON
        for segment in segments:
            print(json.dumps({"segment": segment}))
            
    except Exception as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: python diarize.py <audio_path>"}), file=sys.stderr)
        sys.exit(1)
    
    audio_path = sys.argv[1]
    diarize_audio(audio_path)

