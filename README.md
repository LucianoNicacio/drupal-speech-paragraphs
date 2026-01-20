# Speech Paragraphs

Drupal module that adds text-to-speech and speech-to-text to paragraphs using the browser's Web Speech API.

Built this because a client needed accessibility features for content-heavy pages. The TTS widget floats over paragraphs without messing up your existing styles—took a while to get that right.

## What it does

**Text-to-Speech**: Adds a little speaker button to paragraphs. Click it, the content gets read aloud. Users can adjust speed and pick different voices.

**Speech-to-Text**: Voice dictation for text fields. Useful for forms or any paragraph with text input. Handles voice commands for punctuation too ("period", "new paragraph", etc).

## Requirements

- Drupal 9/10/11
- Paragraphs module
- HTTPS (required for speech recognition—browser security thing)
- Modern browser (Chrome/Edge work best, Firefox/Safari have limited speech recognition)

## Installation

```bash
# Drop it in modules/custom
drush en speech_paragraphs
drush cr
```

## Setup

### Option 1: Dedicated paragraph types

Create a paragraph type with machine name `text_to_speech` or `speech_to_text` and the module picks it up automatically.

### Option 2: Add to existing paragraphs

Add a boolean field called `field_enable_tts` or `field_enable_stt` to any paragraph type. When checked, the speech features activate.

### Fields for STT paragraphs

If you're using speech-to-text, you can add these optional fields:
- `field_stt_language` (list) - Language code like "en-US", "es-ES"
- `field_stt_autostart` (boolean) - Start listening when field gets focus

## How the TTS widget works

The widget is absolutely positioned so it doesn't break your paragraph layout. That was the main headache—making sure it works with carousels, tabs, and complex paragraph structures without wrapping content in extra divs.

It also handles:
- Skipping hidden content (inactive carousel slides, etc)
- Adding natural pauses between paragraphs and headings
- Stripping out navigation elements, buttons, SVGs

## Voice commands (STT)

When dictating, users can say:
- "period", "comma", "question mark", "exclamation"
- "new line", "new paragraph"
- "delete last" (removes last word)
- "clear all"

## Browser support

TTS works everywhere. Speech recognition is Chrome/Edge only really—Firefox has experimental support, Safari doesn't support it at all. The module degrades gracefully, just won't show STT controls on unsupported browsers.

## Theming

Templates are in the `templates/` folder. Copy to your theme to override.

CSS uses generic colors (blue/green/amber) so it should fit most designs. Override `.tts-trigger`, `.tts-btn`, etc in your theme if you need brand colors.

## Known quirks

- Chrome loads voices asynchronously, so there's a slight delay before the voice dropdown populates
- Some voices sound better than others—the Google ones are usually good
- HTTPS is mandatory for STT, even on localhost (use `drush serve --uri=https://localhost:8888` or similar)

## License

GPL-2.0-or-later
