function animateBlock() {
      let f = parseInt(document.getElementById('fRange').value);
      let m = parseInt(document.getElementById('mRange').value);
      let a = f/m;
      document.getElementById('aCalc').innerText = a.toFixed(1);
      let block = document.getElementById('block');
      
      // Reset position
      block.style.transition = 'none';
      block.style.left = '0';
      
      // Trigger reflow
      void block.offsetWidth; 
      
      // Animate based on acceleration
      let time = Math.sqrt(2 * 400 / (a * 10)); // Simulated time for s=400px
      block.style.transition = `left ${time}s cubic-bezier(0.4, 0, 1, 1)`; // Constant acceleration curve approximation
      block.style.left = '400px';
    }
    
    document.getElementById('fRange').oninput = function(){
      document.getElementById('fVal').innerText = this.value; 
      document.getElementById('aCalc').innerText = (this.value/document.getElementById('mRange').value).toFixed(1);
    };
    
    document.getElementById('mRange').oninput = function(){
      document.getElementById('mVal').innerText = this.value; 
      document.getElementById('block').innerText = this.value + ' kg'; 
      document.getElementById('aCalc').innerText = (document.getElementById('fRange').value/this.value).toFixed(1);
    };
  