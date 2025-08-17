document.addEventListener('DOMContentLoaded', () => {
    // Global variables
    let vocabDeck = [];
    let voices = {};
    let areVoicesReady = false;
    let currentCardIndex = 0;
    let isAutoPlaying = false; // The flag for auto-play state
    let quizState = {};
    
    // DOM Elements
    const views = document.querySelectorAll('.view');
    const autoPlayToggleButton = document.getElementById('auto-play-toggle-button');

    // --- INITIALIZATION ---
    function initializeApp() {
        initializeVoices()
            .then(() => {
                console.log("Audio system ready.");
                setupEventListeners();
            })
            .catch(error => {
                console.error("Failed to initialize audio:", error);
                alert("Could not initialize the audio system. Please refresh the page.");
            });
    }

    function initializeVoices() {
        return new Promise((resolve, reject) => {
            let voiceCheckInterval = setInterval(() => {
                const voiceList = speechSynthesis.getVoices();
                if (voiceList.length > 0) {
                    voices['ja-JP'] = voiceList.find(v => v.lang === 'ja-JP');
                    voices['en-US'] = voiceList.find(v => v.lang === 'en-US' || v.lang.startsWith('en'));
                    voices['bn-BD'] = voiceList.find(v => v.lang === 'bn-BD' || v.lang === 'bn-IN');
                    areVoicesReady = true;
                    clearInterval(voiceCheckInterval);
                    resolve();
                }
            }, 100);
            setTimeout(() => {
                if (!areVoicesReady) {
                    clearInterval(voiceCheckInterval);
                    reject(new Error("Speech synthesis voices failed to load."));
                }
            }, 3000);
        });
    }
    
    // --- FILE UPLOAD ---
    function handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        if (file.type !== "application/json") {
            alert("Error: Please upload a valid .json file.");
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const newVocab = JSON.parse(e.target.result);
                if (!Array.isArray(newVocab) || newVocab.length === 0) throw new Error("JSON is not a valid vocabulary array or is empty.");
                const firstItem = newVocab[0];
                if (!firstItem.kanji || !firstItem.en || !firstItem.bn) throw new Error("JSON objects are missing required keys (kanji, en, bn).");
                vocabDeck = newVocab;
                alert(`Successfully loaded ${vocabDeck.length} new words!`);
                enableAppFeatures();
                showView('learning-view');
                loadCard(0);
            } catch (error) {
                alert(`Error parsing JSON file: ${error.message}`);
            }
        };
        reader.readAsText(file);
    }

    // --- FEATURE MANAGEMENT ---
    function enableAppFeatures() {
        document.getElementById('jlpt-button').disabled = false;
        document.getElementById('street-button').disabled = false;
        document.getElementById('quiz-button').disabled = false;
        document.querySelector('.app-header p').textContent = 'Vocabulary loaded. Select a path.';
    }

    // --- AUDIO & AUTO-PLAY ---
    function playSequence(queue) {
        return new Promise(resolve => {
            if (!areVoicesReady) {
                alert("Audio system is not ready. Please wait a moment.");
                resolve(); return;
            }
            speechSynthesis.cancel();
            let currentIndex = 0;
            function speakNext() {
                if (!isAutoPlaying && queue.length > 1) { // Stop if auto-play was cancelled mid-sequence
                    resolve(); return;
                }
                if (currentIndex >= queue.length) {
                    resolve(); return;
                }
                const item = queue[currentIndex++];
                if (!item.voice) { speakNext(); return; }
                const utterance = new SpeechSynthesisUtterance(item.text);
                Object.assign(utterance, { voice: item.voice, lang: item.lang, rate: item.rate || 1.0 });
                utterance.onend = speakNext;
                utterance.onerror = (e) => { console.error('Speech error:', e.error); speakNext(); };
                speechSynthesis.speak(utterance);
            }
            speakNext();
        });
    }

    async function startAutoPlayLoop() {
        if (!isAutoPlaying) return; // Exit condition
    
        const card = vocabDeck[currentCardIndex];
        const fullQueue = [
            { text: card.kanji, lang: 'ja-JP', voice: voices['ja-JP'], rate: 0.9 },
            { text: card.en, lang: 'en-US', voice: voices['en-US'] },
            { text: card.bn, lang: 'bn-BD', voice: voices['bn-BD'], rate: 0.9 },
            { text: card.jp_sentence_plain, lang: 'ja-JP', voice: voices['ja-JP'] },
            { text: card.en_sentence, lang: 'en-US', voice: voices['en-US'] },
            { text: card.bn_sentence, lang: 'bn-BD', voice: voices['bn-BD'], rate: 0.9 }
        ];
    
        await playSequence(fullQueue);
    
        if (isAutoPlaying) { // Check again after the long audio sequence
            await new Promise(resolve => setTimeout(resolve, 1500)); // Pause between cards
            if(isAutoPlaying) {
                loadNextCard();
                startAutoPlayLoop(); // Continue the loop
            }
        }
    }

    function toggleAutoPlay() {
        isAutoPlaying = !isAutoPlaying;
        if (isAutoPlaying) {
            autoPlayToggleButton.classList.add('active');
            autoPlayToggleButton.innerHTML = `<i class="material-icons">stop_circle</i>Stop`;
            startAutoPlayLoop();
        } else {
            speechSynthesis.cancel();
            autoPlayToggleButton.classList.remove('active');
            autoPlayToggleButton.innerHTML = `<i class="material-icons">play_circle_filled</i>Auto Play`;
        }
    }

    // --- VIEW & CARD MANAGEMENT ---
    function showView(viewId) {
        if(isAutoPlaying) toggleAutoPlay(); // Stop auto-play when changing views
        views.forEach(view => view.style.display = 'none');
        document.getElementById(viewId).style.display = 'block';
    }

    function loadCard(index) {
        if (!vocabDeck.length) return;
        currentCardIndex = index;
        const card = vocabDeck[index];
        document.querySelector('#vocab-display .kanji').textContent = card.kanji;
        document.querySelector('#vocab-display .furigana').textContent = card.furigana;
        document.getElementById('en-meaning').textContent = card.en;
        document.getElementById('bn-meaning').textContent = card.bn;
        document.querySelector('#sentence-display .jp-sentence').innerHTML = card.jp_sentence_html;
        document.querySelector('.en-sentence-translation').textContent = card.en_sentence;
        document.querySelector('.bn-sentence-translation').textContent = card.bn_sentence;
    }
    
    function loadNextCard() {
        currentCardIndex = (currentCardIndex + 1) % vocabDeck.length;
        loadCard(currentCardIndex);
    }
    
    // --- EVENT LISTENERS ---
    function setupEventListeners() {
        document.getElementById('vocab-upload-input').addEventListener('change', handleFileUpload);
        document.querySelectorAll('.back-button').forEach(btn => btn.addEventListener('click', () => showView('dashboard')));
        document.getElementById('jlpt-button').addEventListener('click', () => { showView('learning-view'); loadCard(0); });
        document.getElementById('street-button').addEventListener('click', () => { showView('learning-view'); loadCard(Math.min(4, vocabDeck.length - 1)); });
        document.getElementById('quiz-button').addEventListener('click', () => { showView('quiz-view'); startQuiz(); });

        autoPlayToggleButton.addEventListener('click', toggleAutoPlay);
        document.getElementById('next-card-button').addEventListener('click', loadNextCard);

        document.getElementById('read-word-button').addEventListener('click', () => {
            const card = vocabDeck[currentCardIndex];
            playSequence([
                { text: card.kanji, lang: 'ja-JP', voice: voices['ja-JP'], rate: 0.9 },
                { text: card.en, lang: 'en-US', voice: voices['en-US'] },
                { text: card.bn, lang: 'bn-BD', voice: voices['bn-BD'], rate: 0.9 }
            ]);
        });
        document.getElementById('read-sentence-button').addEventListener('click', () => {
            const card = vocabDeck[currentCardIndex];
            playSequence([
                { text: card.jp_sentence_plain, lang: 'ja-JP', voice: voices['ja-JP'] },
                { text: card.en_sentence, lang: 'en-US', voice: voices['en-US'] },
                { text: card.bn_sentence, lang: 'bn-BD', voice: voices['bn-BD'], rate: 0.9 }
            ]);
        });
        
        // Setup quiz listeners (simplified)
        setupQuizListeners();
    }
    
    // --- QUIZ LOGIC ---
    function setupQuizListeners() {
        const quizOptionsContainer = document.getElementById('quiz-options');
        const nextQuestionButton = document.getElementById('next-question-button');
        document.getElementById('play-quiz-word-button').addEventListener('click', () => {
            if (quizState.questions && quizState.questions[quizState.currentQ]) {
                playSequence([{ text: quizState.questions[quizState.currentQ].kanji, lang: 'ja-JP', voice: voices['ja-JP'] }]);
            }
        });
        quizOptionsContainer.addEventListener('click', e => {
            if (e.target.tagName !== 'BUTTON' || e.target.disabled) return;
            document.querySelectorAll('.quiz-option').forEach(btn => btn.disabled = true);
            const correctKanji = quizState.questions[quizState.currentQ].kanji;
            const selectedKanji = e.target.dataset.kanji;
            const correctButton = Array.from(quizOptionsContainer.children).find(btn => btn.dataset.kanji === correctKanji);
            if (selectedKanji === correctKanji) {
                quizState.score++; e.target.classList.add('correct');
            } else {
                e.target.classList.add('incorrect'); correctButton?.classList.add('correct-answer');
            }
            document.getElementById('quiz-answer-feedback').style.display = 'block';
            nextQuestionButton.style.display = 'block';
            if (quizState.currentQ === quizState.questions.length - 1) {
                nextQuestionButton.textContent = 'Finish Quiz';
            }
        });
        document.getElementById('listen-answer-button').addEventListener('click', () => {
            const card = quizState.questions[quizState.currentQ];
            playSequence([ { text: card.kanji, lang: 'ja-JP', voice: voices['ja-JP'], rate: 0.9 }, { text: card.en, lang: 'en-US', voice: voices['en-US'] } ]);
        });
        nextQuestionButton.addEventListener('click', () => {
            if (quizState.currentQ === quizState.questions.length - 1) {
                alert(`Quiz Finished! Final Score: ${quizState.score} / ${quizState.questions.length}`);
                showView('dashboard');
            } else {
                quizState.currentQ++; loadQuizQuestion();
            }
        });
    }

    function startQuiz() {
        if (!vocabDeck.length) { alert("Please upload a vocabulary file first."); showView('dashboard'); return; }
        quizState = { questions: [...vocabDeck].sort(() => 0.5 - Math.random()).slice(0, 4), currentQ: 0, score: 0 };
        loadQuizQuestion();
    }
    function loadQuizQuestion() {
        document.getElementById('quiz-answer-feedback').style.display = 'none';
        document.getElementById('next-question-button').style.display = 'none';
        document.getElementById('next-question-button').textContent = 'Next';
        document.getElementById('score-display').textContent = `Score: ${quizState.score} / ${quizState.questions.length}`;
        const questionData = quizState.questions[quizState.currentQ];
        const distractors = vocabDeck.filter(d => d.kanji !== questionData.kanji).sort(() => 0.5 - Math.random()).slice(0, 3);
        const options = [questionData, ...distractors].sort(() => 0.5 - Math.random());
        const quizOptionsContainer = document.getElementById('quiz-options');
        quizOptionsContainer.innerHTML = '';
        options.forEach(opt => {
            const button = document.createElement('button');
            button.className = 'quiz-option';
            button.textContent = opt.en;
            button.dataset.kanji = opt.kanji;
            quizOptionsContainer.appendChild(button);
        });
        playSequence([{ text: questionData.kanji, lang: 'ja-JP', voice: voices['ja-JP'] }]);
    }

    // --- START THE APP ---
    initializeApp();
});
