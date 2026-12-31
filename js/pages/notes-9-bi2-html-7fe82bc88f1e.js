// Preloader
    window.addEventListener('load', () => {
      const preloader = document.getElementById('preloader');
      if(preloader) { setTimeout(() => { preloader.style.opacity = '0'; setTimeout(() => preloader.style.display = 'none', 500); }, 800); }
    });

    // Quiz Logic
    let score = 0;
    let answered = 0;

    function checkAnswer(element) {
      const parent = element.parentElement;
      
      // Prevent multiple clicks on same question
      if (parent.querySelector('.correct') || parent.querySelector('.wrong')) {
        return;
      }
      
      const isCorrect = element.dataset.correct === 'true';
      
      if (isCorrect) {
        element.classList.add('correct');
        score++;
      } else {
        element.classList.add('wrong');
        // Highlight correct answer
        parent.querySelectorAll('.quiz-option').forEach(opt => {
          if (opt.dataset.correct === 'true') opt.classList.add('correct');
        });
      }
      
      answered++;
      
      // Show score after all answered
      if (answered === 3) {
        const scoreDiv = document.getElementById('quiz-score');
        document.getElementById('score-display').textContent = score;
        scoreDiv.style.display = 'block';
        
        // Also highlight correct answers in all questions
        document.querySelectorAll('.quiz-option').forEach(opt => {
          if (opt.dataset.correct === 'true') opt.classList.add('correct');
        });
      }
    }
  