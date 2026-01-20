/**
 * @file
 * Speech-to-Text functionality using Web Speech API.
 */

(function (Drupal, drupalSettings, once) {
  'use strict';

  /**
   * Speech Recognition handler class.
   */
  class SpeechToText {
    constructor(element) {
      this.element = element;
      this.targetField = element.querySelector('.stt-target-field');
      this.controls = element.querySelector('.stt-controls');
      this.recognition = null;
      this.isListening = false;
      this.finalTranscript = '';
      this.interimTranscript = '';
      
      // Check browser support
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        this.showError('Your browser does not support speech recognition.');
        return;
      }
      
      this.recognition = new SpeechRecognition();
      this.init();
    }

    init() {
      this.setupRecognition();
      this.createControls();
      this.attachEventListeners();
    }

    setupRecognition() {
      // Configure recognition
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = this.element.dataset.lang || 'en-US';
      this.recognition.maxAlternatives = 1;
      
      // Recognition event handlers
      this.recognition.onstart = () => {
        this.isListening = true;
        this.updateUI('listening');
        this.showStatus('Listening... Speak now');
      };
      
      this.recognition.onresult = (event) => {
        this.interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          
          if (event.results[i].isFinal) {
            this.finalTranscript += transcript + ' ';
            this.updateTargetField(this.finalTranscript);
            this.showConfidence(event.results[i][0].confidence);
          } else {
            this.interimTranscript += transcript;
            this.showInterimResult(this.interimTranscript);
          }
        }
        
        this.updateDisplay();
      };
      
      this.recognition.onerror = (event) => {
        this.handleError(event.error);
      };
      
      this.recognition.onend = () => {
        this.isListening = false;
        this.updateUI('stopped');
        
        // Auto-restart if still enabled
        if (this.element.querySelector('.stt-toggle')?.checked) {
          setTimeout(() => {
            if (!this.isListening) {
              this.start();
            }
          }, 1000);
        }
      };
      
      this.recognition.onnomatch = () => {
        this.showStatus('No speech detected. Try again.');
      };
      
      this.recognition.onspeechend = () => {
        this.showStatus('Speech ended');
      };
    }

    createControls() {
      const controlsHTML = `
        <div class="stt-control-panel">
          <button class="stt-start" aria-label="Start Recording">
            <span class="stt-icon">🎤</span>
            <span class="stt-label">Start Dictation</span>
          </button>
          <button class="stt-stop" aria-label="Stop Recording" style="display:none;">
            <span class="stt-icon">⏹️</span>
            <span class="stt-label">Stop</span>
          </button>
          
          <label class="stt-continuous-label">
            <input type="checkbox" class="stt-toggle">
            <span>Continuous mode</span>
          </label>
          
          <div class="stt-settings">
            <label class="stt-language-label">
              Language:
              <select class="stt-language">
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
                <option value="it-IT">Italian</option>
                <option value="pt-BR">Portuguese (Brazil)</option>
                <option value="ru-RU">Russian</option>
                <option value="zh-CN">Chinese (Mandarin)</option>
                <option value="ja-JP">Japanese</option>
                <option value="ko-KR">Korean</option>
                <option value="ar-SA">Arabic</option>
              </select>
            </label>
            
            <button class="stt-clear" aria-label="Clear">
              <span class="stt-icon">🗑️</span>
              <span>Clear</span>
            </button>
            
            <button class="stt-copy" aria-label="Copy">
              <span class="stt-icon">📋</span>
              <span>Copy</span>
            </button>
          </div>
          
          <div class="stt-status">
            <div class="stt-status-indicator"></div>
            <span class="stt-status-text">Ready</span>
          </div>
          
          <div class="stt-results">
            <div class="stt-interim-results"></div>
            <div class="stt-final-results"></div>
            <div class="stt-confidence" style="display:none;">
              Confidence: <span class="confidence-value">0%</span>
            </div>
          </div>
          
          <div class="stt-commands">
            <details>
              <summary>Voice Commands</summary>
              <ul>
                <li><strong>"new paragraph"</strong> - Start a new paragraph</li>
                <li><strong>"period"</strong> - Add a period</li>
                <li><strong>"comma"</strong> - Add a comma</li>
                <li><strong>"question mark"</strong> - Add a ?</li>
                <li><strong>"exclamation"</strong> - Add an !</li>
                <li><strong>"new line"</strong> - Add a line break</li>
                <li><strong>"delete last"</strong> - Remove last word</li>
                <li><strong>"clear all"</strong> - Clear everything</li>
              </ul>
            </details>
          </div>
        </div>
      `;
      
      if (this.controls) {
        this.controls.innerHTML = controlsHTML;
      } else {
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'stt-controls';
        controlsDiv.innerHTML = controlsHTML;
        
        // Insert after target field
        if (this.targetField) {
          this.targetField.parentNode.insertBefore(controlsDiv, this.targetField.nextSibling);
        } else {
          this.element.appendChild(controlsDiv);
        }
        this.controls = controlsDiv;
      }
    }

    attachEventListeners() {
      // Start button
      this.controls.querySelector('.stt-start').addEventListener('click', () => {
        this.start();
      });
      
      // Stop button
      this.controls.querySelector('.stt-stop').addEventListener('click', () => {
        this.stop();
      });
      
      // Clear button
      this.controls.querySelector('.stt-clear').addEventListener('click', () => {
        this.clear();
      });
      
      // Copy button
      this.controls.querySelector('.stt-copy').addEventListener('click', () => {
        this.copyToClipboard();
      });
      
      // Language selector
      this.controls.querySelector('.stt-language').addEventListener('change', (e) => {
        this.recognition.lang = e.target.value;
        if (this.isListening) {
          this.stop();
          setTimeout(() => this.start(), 100);
        }
      });
      
      // Keyboard shortcuts
      document.addEventListener('keydown', (e) => {
        // Ctrl+Shift+S to toggle recording
        if (e.ctrlKey && e.shiftKey && e.key === 'S') {
          e.preventDefault();
          if (this.isListening) {
            this.stop();
          } else {
            this.start();
          }
        }
      });
      
      // Make target field aware of voice input
      if (this.targetField) {
        // Add voice input indicator
        this.targetField.classList.add('voice-input-enabled');
        
        // Focus field when starting recognition
        this.targetField.addEventListener('focus', () => {
          const autoStart = this.element.dataset.autostart === 'true';
          if (autoStart && !this.isListening) {
            this.start();
          }
        });
      }
    }

    start() {
      if (this.isListening) return;
      
      // Request microphone permission if needed
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(() => {
          this.recognition.start();
          this.showStatus('Initializing...');
        })
        .catch(err => {
          this.showError('Microphone access denied. Please allow microphone access.');
          console.error('Microphone error:', err);
        });
    }

    stop() {
      if (!this.isListening) return;
      
      this.recognition.stop();
      this.isListening = false;
      this.updateUI('stopped');
    }

    clear() {
      this.finalTranscript = '';
      this.interimTranscript = '';
      this.updateTargetField('');
      this.updateDisplay();
      this.showStatus('Cleared');
    }

    updateTargetField(text) {
      if (this.targetField) {
        // Apply voice commands
        text = this.processVoiceCommands(text);
        
        if (this.targetField.tagName === 'INPUT' || this.targetField.tagName === 'TEXTAREA') {
          this.targetField.value = text;
          // Trigger change event for Drupal forms
          this.targetField.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          this.targetField.textContent = text;
        }
      }
    }

    processVoiceCommands(text) {
      // Process voice commands
      const commands = {
        'new paragraph': '\n\n',
        'new line': '\n',
        'period': '.',
        'comma': ',',
        'question mark': '?',
        'exclamation': '!',
        'exclamation point': '!',
        'colon': ':',
        'semicolon': ';',
        'open quote': '"',
        'close quote': '"',
        'dash': '-',
        'hyphen': '-',
      };
      
      let processedText = text;
      
      // Replace voice commands with punctuation
      Object.keys(commands).forEach(command => {
        const regex = new RegExp(`\\s*${command}\\s*`, 'gi');
        processedText = processedText.replace(regex, commands[command] + ' ');
      });
      
      // Special commands
      if (processedText.includes('delete last')) {
        const words = processedText.split(' ');
        const deleteIndex = words.indexOf('delete');
        if (deleteIndex > 0) {
          words.splice(deleteIndex - 1, 3); // Remove word before "delete last"
          processedText = words.join(' ');
        }
      }
      
      if (processedText.includes('clear all')) {
        return '';
      }
      
      // Capitalize first letter after period
      processedText = processedText.replace(/\. ([a-z])/g, (match, letter) => `. ${letter.toUpperCase()}`);
      
      // Capitalize first letter
      if (processedText.length > 0) {
        processedText = processedText[0].toUpperCase() + processedText.slice(1);
      }
      
      return processedText.trim();
    }

    updateDisplay() {
      const finalResults = this.controls.querySelector('.stt-final-results');
      const interimResults = this.controls.querySelector('.stt-interim-results');
      
      if (finalResults) {
        finalResults.textContent = this.finalTranscript;
      }
      
      if (interimResults) {
        interimResults.textContent = this.interimTranscript;
      }
    }

    updateUI(state) {
      const startBtn = this.controls.querySelector('.stt-start');
      const stopBtn = this.controls.querySelector('.stt-stop');
      const indicator = this.controls.querySelector('.stt-status-indicator');
      
      switch(state) {
        case 'listening':
          startBtn.style.display = 'none';
          stopBtn.style.display = 'inline-block';
          indicator.classList.add('listening');
          this.element.classList.add('stt-active');
          break;
        case 'stopped':
        default:
          startBtn.style.display = 'inline-block';
          stopBtn.style.display = 'none';
          indicator.classList.remove('listening');
          this.element.classList.remove('stt-active');
      }
    }

    showStatus(message) {
      const statusText = this.controls.querySelector('.stt-status-text');
      if (statusText) {
        statusText.textContent = message;
      }
    }

    showInterimResult(text) {
      const interimDiv = this.controls.querySelector('.stt-interim-results');
      if (interimDiv) {
        interimDiv.textContent = text;
        interimDiv.style.opacity = '0.7';
      }
    }

    showConfidence(confidence) {
      const confDiv = this.controls.querySelector('.stt-confidence');
      const confValue = this.controls.querySelector('.confidence-value');
      
      if (confDiv && confValue) {
        confDiv.style.display = 'block';
        confValue.textContent = `${Math.round(confidence * 100)}%`;
      }
    }

    copyToClipboard() {
      const text = this.finalTranscript || this.targetField?.value || this.targetField?.textContent;
      
      if (text) {
        navigator.clipboard.writeText(text).then(() => {
          this.showStatus('Copied to clipboard!');
        }).catch(err => {
          console.error('Copy failed:', err);
          this.showError('Failed to copy to clipboard');
        });
      }
    }

    handleError(error) {
      switch(error) {
        case 'no-speech':
          this.showError('No speech detected. Please try again.');
          break;
        case 'audio-capture':
          this.showError('No microphone found. Please check your microphone.');
          break;
        case 'not-allowed':
          this.showError('Microphone permission denied. Please allow access.');
          break;
        case 'network':
          this.showError('Network error. Please check your connection.');
          break;
        default:
          this.showError(`Error: ${error}`);
      }
      
      this.stop();
    }

    showError(message) {
      console.error('STT Error:', message);
      this.showStatus(`Error: ${message}`);
      
      const errorDiv = document.createElement('div');
      errorDiv.className = 'stt-error';
      errorDiv.textContent = message;
      this.controls.appendChild(errorDiv);
      setTimeout(() => errorDiv.remove(), 5000);
    }
  }

  /**
   * Attach Speech-to-Text to paragraphs.
   */
  Drupal.behaviors.speechToText = {
    attach: function (context, settings) {
      const elements = once('speech-to-text', '.paragraph-stt', context);
      elements.forEach(element => {
        new SpeechToText(element);
      });
    }
  };

})(Drupal, drupalSettings, once);
