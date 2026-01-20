/**
 * @file
 * Text-to-Speech Widget - Non-intrusive floating controls
 * 
 * This implementation:
 * 1. Adds a floating microphone icon that doesn't affect paragraph layout
 * 2. Starts reading immediately on first click
 * 3. Expands to show controls (pause, stop, voice settings) on click
 * 4. Does NOT wrap or modify paragraph content structure
 */

(function (Drupal, drupalSettings, once) {
  'use strict';

  /**
   * Text-to-Speech Widget Class
   */
  class TTSWidget {
    constructor(paragraph) {
      this.paragraph = paragraph;
      this.synthesis = window.speechSynthesis;
      this.utterance = null;
      this.isPaused = false;
      this.isSpeaking = false;
      this.isExpanded = false;
      this.voices = [];
      
      // Check browser support
      if (!('speechSynthesis' in window)) {
        console.warn('TTS: Browser does not support Web Speech API');
        return;
      }
      
      this.init();
    }

    init() {
      this.createWidget();
      this.loadVoices();
      this.bindEvents();
    }

    /**
     * Get text content from paragraph without modifying DOM structure
     * Intelligently skips hidden elements, navigation, buttons, and duplicates
     * Adds natural pauses between paragraphs, headings, and fields
     */
    getTextContent() {
      // Clone the paragraph to extract text without affecting original
      const clone = this.paragraph.cloneNode(true);
      
      // Remove the widget from clone
      const widget = clone.querySelector('.tts-widget');
      if (widget) widget.remove();
      
      // Remove elements that should never be read
      const removeSelectors = [
        'script',
        'style',
        '.tts-widget',
        // Navigation and UI elements
        'nav',
        'button',
        '.tab-btn',
        '.carousel-arrow',
        '.carousel-arrows',
        '.carousel-controls',
        '.carousel-dots',
        '.dot',
        // Hidden carousel slides (not active)
        '.carousel-slide:not(.active)',
        '.news-content:not(.active)',
        // Hidden article cards
        '.article-card:not(.visible)',
        // Placeholders
        '.carousel-placeholder',
        '.placeholder-image',
        // Screen reader only content that would be redundant
        '.visually-hidden',
        '.sr-only',
        // SVG icons
        'svg',
        // Images (alt text can be confusing)
        'img',
      ];
      
      clone.querySelectorAll(removeSelectors.join(', ')).forEach(el => el.remove());
      
      // Also remove any elements with display:none or visibility:hidden
      clone.querySelectorAll('*').forEach(el => {
        const style = el.getAttribute('style') || '';
        if (style.includes('display: none') || style.includes('display:none') ||
            style.includes('visibility: hidden') || style.includes('visibility:hidden')) {
          el.remove();
        }
      });
      
      // Add pause markers after block-level elements for natural speech rhythm
      // Using periods and commas which TTS engines interpret as pauses
      const blockElements = [
        'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'li', 'tr', 'article', 'section', 'header', 'footer',
        'blockquote', 'figcaption', 'dd', 'dt'
      ];
      
      // Add longer pause after headings
      clone.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(el => {
        // Add a period if the heading doesn't end with punctuation
        const text = el.textContent.trim();
        if (text && !/[.!?:;]$/.test(text)) {
          el.textContent = text + '.';
        }
      });
      
      // Add pause markers between paragraphs and block elements
      clone.querySelectorAll(blockElements.join(', ')).forEach(el => {
        const text = el.textContent.trim();
        if (text) {
          // Add sentence-ending punctuation if missing for natural pauses
          if (!/[.!?:;,]$/.test(text)) {
            el.insertAdjacentText('afterend', '. ');
          } else {
            el.insertAdjacentText('afterend', ' ');
          }
        }
      });
      
      // Add pauses between list items
      clone.querySelectorAll('li').forEach((el, index, list) => {
        if (index < list.length - 1) {
          const text = el.textContent.trim();
          if (text && !/[.!?:;,]$/.test(text)) {
            el.insertAdjacentText('afterend', ', ');
          }
        }
      });
      
      // Handle Drupal field wrappers - add pauses between fields
      clone.querySelectorAll('[class*="field--name-"], [class*="field-"], .news-title, .news-description, .category-badge, .article-title, .article-meta').forEach(el => {
        const text = el.textContent.trim();
        if (text && !/[.!?:;]$/.test(text)) {
          el.insertAdjacentText('afterend', '. ');
        }
      });
      
      // Get the text content
      let text = clone.textContent;
      
      // Clean up the text
      // Remove common emoji placeholders
      text = text.replace(/[🏛️📱🎯📰🗞️📋]/g, '');
      
      // Normalize multiple punctuation marks
      text = text.replace(/\.{2,}/g, '.');
      text = text.replace(/,{2,}/g, ',');
      text = text.replace(/\.\s*,/g, '.');
      text = text.replace(/,\s*\./g, '.');
      
      // Normalize whitespace but preserve single spaces after punctuation
      text = text.replace(/\s+/g, ' ');
      
      // Clean up spacing around punctuation
      text = text.replace(/\s+\./g, '.');
      text = text.replace(/\s+,/g, ',');
      text = text.replace(/\.\s*\./g, '.');
      
      // Ensure space after punctuation
      text = text.replace(/\.([A-Za-z])/g, '. $1');
      text = text.replace(/,([A-Za-z])/g, ', $1');
      
      return text.trim();
    }

    /**
     * Create the floating widget - injected into paragraph without wrapping content
     */
    createWidget() {
      const widget = document.createElement('div');
      widget.className = 'tts-widget';
      widget.innerHTML = `
        <button class="tts-trigger" aria-label="Read aloud" title="Read aloud">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
          </svg>
        </button>
        
        <div class="tts-panel" aria-hidden="true">
          <div class="tts-panel-header">
            <h4 class="tts-panel-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              </svg>
              Text to Speech
            </h4>
            <button class="tts-close" aria-label="Close panel">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          
          <div class="tts-status">
            <span class="tts-status-dot"></span>
            <span class="tts-status-text">Ready</span>
          </div>
          
          <div class="tts-playback">
            <button class="tts-btn tts-btn--play" data-action="play">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
              Play
            </button>
            <button class="tts-btn tts-btn--pause" data-action="pause" style="display: none;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16"></rect>
                <rect x="14" y="4" width="4" height="16"></rect>
              </svg>
              Pause
            </button>
            <button class="tts-btn tts-btn--resume" data-action="resume" style="display: none;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3"></polygon>
              </svg>
              Resume
            </button>
            <button class="tts-btn tts-btn--stop" data-action="stop" style="display: none;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <rect x="4" y="4" width="16" height="16"></rect>
              </svg>
              Stop
            </button>
          </div>
          
          <div class="tts-settings">
            <div class="tts-setting">
              <div class="tts-setting-label">
                <span>Speed</span>
                <span class="tts-setting-value tts-rate-value">1.0x</span>
              </div>
              <input type="range" class="tts-rate" min="0.5" max="2" value="1" step="0.1">
            </div>
            
            <div class="tts-setting">
              <div class="tts-setting-label">
                <span>Voice</span>
              </div>
              <select class="tts-voice">
                <option value="">Default</option>
              </select>
            </div>
          </div>
        </div>
      `;
      
      // Insert widget at the beginning of paragraph (position: absolute won't affect layout)
      this.paragraph.insertBefore(widget, this.paragraph.firstChild);
      
      // Store references
      this.widget = widget;
      this.trigger = widget.querySelector('.tts-trigger');
      this.panel = widget.querySelector('.tts-panel');
      this.statusDot = widget.querySelector('.tts-status-dot');
      this.statusText = widget.querySelector('.tts-status-text');
      
      // Button references
      this.playBtn = widget.querySelector('.tts-btn--play');
      this.pauseBtn = widget.querySelector('.tts-btn--pause');
      this.resumeBtn = widget.querySelector('.tts-btn--resume');
      this.stopBtn = widget.querySelector('.tts-btn--stop');
      
      // Settings references
      this.rateInput = widget.querySelector('.tts-rate');
      this.rateValue = widget.querySelector('.tts-rate-value');
      this.voiceSelect = widget.querySelector('.tts-voice');
    }

    /**
     * Load available voices
     */
    loadVoices() {
      const populateVoices = () => {
        this.voices = this.synthesis.getVoices();
        this.voiceSelect.innerHTML = '<option value="">Default</option>';
        
        // Group by language
        const byLang = {};
        this.voices.forEach((voice, index) => {
          const lang = voice.lang.split('-')[0];
          if (!byLang[lang]) byLang[lang] = [];
          byLang[lang].push({ voice, index });
        });
        
        // Add English first
        if (byLang['en']) {
          const group = document.createElement('optgroup');
          group.label = 'English';
          byLang['en'].forEach(({ voice, index }) => {
            const opt = document.createElement('option');
            opt.value = index;
            opt.textContent = voice.name;
            group.appendChild(opt);
          });
          this.voiceSelect.appendChild(group);
        }
        
        // Add other languages
        Object.keys(byLang).sort().forEach(lang => {
          if (lang !== 'en') {
            const group = document.createElement('optgroup');
            group.label = lang.toUpperCase();
            byLang[lang].forEach(({ voice, index }) => {
              const opt = document.createElement('option');
              opt.value = index;
              opt.textContent = voice.name;
              group.appendChild(opt);
            });
            this.voiceSelect.appendChild(group);
          }
        });
      };
      
      populateVoices();
      
      // Chrome loads voices async
      if (this.synthesis.onvoiceschanged !== undefined) {
        this.synthesis.onvoiceschanged = populateVoices;
      }
    }

    /**
     * Bind event listeners
     */
    bindEvents() {
      // Main trigger button - first click plays, subsequent clicks toggle panel
      this.trigger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (!this.isSpeaking && !this.isPaused) {
          // First click: start playing and expand panel
          this.speak();
          this.expandPanel();
        } else if (this.isSpeaking && !this.isPaused) {
          // Currently playing: pause
          this.pause();
        } else if (this.isPaused) {
          // Currently paused: resume
          this.resume();
        }
      });
      
      // Close button
      this.panel.querySelector('.tts-close').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.collapsePanel();
      });
      
      // Playback buttons
      this.playBtn.addEventListener('click', () => this.speak());
      this.pauseBtn.addEventListener('click', () => this.pause());
      this.resumeBtn.addEventListener('click', () => this.resume());
      this.stopBtn.addEventListener('click', () => this.stop());
      
      // Rate slider
      this.rateInput.addEventListener('input', (e) => {
        this.rateValue.textContent = `${e.target.value}x`;
      });
      
      // Click outside to close
      document.addEventListener('click', (e) => {
        if (this.isExpanded && !this.widget.contains(e.target)) {
          this.collapsePanel();
        }
      });
      
      // Keyboard support
      this.trigger.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.trigger.click();
        }
      });
      
      // Listen for carousel/tab navigation changes
      this.bindNavigationListeners();
    }
    
    /**
     * Bind listeners for carousel and tab navigation
     * When user switches slides or tabs, stop current speech and read new content
     */
    bindNavigationListeners() {
      // Tab buttons (category filters)
      const tabButtons = this.paragraph.querySelectorAll('.tab-btn, [data-category]');
      tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          if (this.isSpeaking || this.isPaused) {
            // Small delay to let the DOM update with new active content
            setTimeout(() => {
              this.stop();
              this.speak();
            }, 100);
          }
        });
      });
      
      // Carousel arrows
      const carouselArrows = this.paragraph.querySelectorAll('.carousel-arrow, .carousel-prev, .carousel-next');
      carouselArrows.forEach(arrow => {
        arrow.addEventListener('click', () => {
          if (this.isSpeaking || this.isPaused) {
            setTimeout(() => {
              this.stop();
              this.speak();
            }, 100);
          }
        });
      });
      
      // Carousel dots
      const carouselDots = this.paragraph.querySelectorAll('.dot, .carousel-dot');
      carouselDots.forEach(dot => {
        dot.addEventListener('click', () => {
          if (this.isSpeaking || this.isPaused) {
            setTimeout(() => {
              this.stop();
              this.speak();
            }, 100);
          }
        });
      });
      
      // Watch for class changes on slides (MutationObserver)
      // This catches programmatic slide changes
      this.observeSlideChanges();
    }
    
    /**
     * Use MutationObserver to detect when active slide/content changes
     */
    observeSlideChanges() {
      // Elements to observe for class changes
      const observeSelectors = [
        '.carousel-slide',
        '.news-content',
        '.tab-btn'
      ];
      
      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
            const target = mutation.target;
            // Check if element became active
            if (target.classList.contains('active') || target.classList.contains('visible')) {
              // Only restart speech if we were already speaking
              if (this.isSpeaking || this.isPaused) {
                // Debounce to avoid multiple triggers
                clearTimeout(this.slideChangeTimeout);
                this.slideChangeTimeout = setTimeout(() => {
                  this.stop();
                  this.speak();
                }, 150);
              }
            }
          }
        });
      });
      
      // Observe all slides and content areas
      observeSelectors.forEach(selector => {
        this.paragraph.querySelectorAll(selector).forEach(el => {
          observer.observe(el, { attributes: true, attributeFilter: ['class'] });
        });
      });
      
      // Store observer reference for cleanup
      this.slideObserver = observer;
    }

    /**
     * Expand the control panel
     */
    expandPanel() {
      this.panel.style.display = 'flex';
      // Force reflow for animation
      this.panel.offsetHeight;
      this.panel.classList.add('is-visible');
      this.panel.setAttribute('aria-hidden', 'false');
      this.isExpanded = true;
    }

    /**
     * Collapse the control panel
     */
    collapsePanel() {
      this.panel.classList.remove('is-visible');
      this.panel.setAttribute('aria-hidden', 'true');
      
      // Hide after animation
      setTimeout(() => {
        if (!this.isExpanded) {
          this.panel.style.display = 'none';
        }
      }, 200);
      
      this.isExpanded = false;
    }

    /**
     * Start speaking
     */
    speak() {
      // Cancel any existing speech
      this.synthesis.cancel();
      
      const text = this.getTextContent();
      if (!text) {
        this.showError('No text content found');
        return;
      }
      
      this.utterance = new SpeechSynthesisUtterance(text);
      
      // Set voice
      if (this.voiceSelect.value && this.voices[this.voiceSelect.value]) {
        this.utterance.voice = this.voices[this.voiceSelect.value];
      }
      
      // Set rate
      this.utterance.rate = parseFloat(this.rateInput.value);
      
      // Event handlers
      this.utterance.onstart = () => {
        this.isSpeaking = true;
        this.isPaused = false;
        this.updateUI('playing');
      };
      
      this.utterance.onend = () => {
        this.isSpeaking = false;
        this.isPaused = false;
        this.updateUI('stopped');
      };
      
      this.utterance.onpause = () => {
        this.isPaused = true;
        this.updateUI('paused');
      };
      
      this.utterance.onresume = () => {
        this.isPaused = false;
        this.updateUI('playing');
      };
      
      this.utterance.onerror = (e) => {
        console.error('TTS Error:', e);
        this.isSpeaking = false;
        this.isPaused = false;
        this.updateUI('stopped');
        if (e.error !== 'canceled') {
          this.showError(`Speech error: ${e.error}`);
        }
      };
      
      this.synthesis.speak(this.utterance);
    }

    /**
     * Pause speech
     */
    pause() {
      if (this.synthesis.speaking && !this.isPaused) {
        this.synthesis.pause();
      }
    }

    /**
     * Resume speech
     */
    resume() {
      if (this.synthesis.paused) {
        this.synthesis.resume();
      }
    }

    /**
     * Stop speech
     */
    stop() {
      this.synthesis.cancel();
      this.isSpeaking = false;
      this.isPaused = false;
      this.updateUI('stopped');
    }

    /**
     * Update UI based on state
     */
    updateUI(state) {
      // Update trigger button
      this.trigger.classList.remove('is-playing', 'is-paused');
      
      // Update status
      this.statusDot.classList.remove('is-playing', 'is-paused');
      
      // Update paragraph
      this.paragraph.classList.remove('is-speaking');
      
      // Update buttons
      this.playBtn.style.display = 'none';
      this.pauseBtn.style.display = 'none';
      this.resumeBtn.style.display = 'none';
      this.stopBtn.style.display = 'none';
      
      switch (state) {
        case 'playing':
          this.trigger.classList.add('is-playing');
          this.statusDot.classList.add('is-playing');
          this.statusText.textContent = 'Playing...';
          this.paragraph.classList.add('is-speaking');
          this.pauseBtn.style.display = 'inline-flex';
          this.stopBtn.style.display = 'inline-flex';
          break;
          
        case 'paused':
          this.trigger.classList.add('is-paused');
          this.statusDot.classList.add('is-paused');
          this.statusText.textContent = 'Paused';
          this.resumeBtn.style.display = 'inline-flex';
          this.stopBtn.style.display = 'inline-flex';
          break;
          
        case 'stopped':
        default:
          this.statusText.textContent = 'Ready';
          this.playBtn.style.display = 'inline-flex';
          break;
      }
    }

    /**
     * Show error message
     */
    showError(message) {
      // Remove existing error
      const existing = this.panel.querySelector('.tts-error');
      if (existing) existing.remove();
      
      const error = document.createElement('div');
      error.className = 'tts-error';
      error.textContent = message;
      this.panel.appendChild(error);
      
      setTimeout(() => error.remove(), 5000);
    }

    /**
     * Cleanup
     */
    destroy() {
      this.stop();
      
      // Disconnect the MutationObserver
      if (this.slideObserver) {
        this.slideObserver.disconnect();
      }
      
      // Clear any pending timeouts
      if (this.slideChangeTimeout) {
        clearTimeout(this.slideChangeTimeout);
      }
      
      if (this.widget) {
        this.widget.remove();
      }
    }
  }

  /**
   * Drupal behavior
   */
  Drupal.behaviors.textToSpeechWidget = {
    attach: function (context, settings) {
      // Find all paragraphs with TTS enabled
      const paragraphs = once('tts-widget', '.paragraph-tts', context);
      
      paragraphs.forEach(paragraph => {
        // Don't add widget if already has one
        if (paragraph.querySelector('.tts-widget')) return;
        
        // Create widget instance
        paragraph.ttsWidget = new TTSWidget(paragraph);
      });
    },
    
    detach: function (context, settings, trigger) {
      if (trigger === 'unload') {
        const paragraphs = context.querySelectorAll ? 
          context.querySelectorAll('.paragraph-tts') : [];
        
        paragraphs.forEach(paragraph => {
          if (paragraph.ttsWidget) {
            paragraph.ttsWidget.destroy();
          }
        });
      }
    }
  };

})(Drupal, drupalSettings, once);
