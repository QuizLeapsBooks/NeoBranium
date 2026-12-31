let swingInterval;
    function startSwing() {
      if(swingInterval) clearInterval(swingInterval);
      let t = 0;
      swingInterval = setInterval(()=>{
        t += 0.08;
        // Cosine wave for PE (max at ends, min at center)
        let pe = (Math.cos(t) + 1) * 50;
        document.getElementById('peBar').style.height = pe + '%';
        document.getElementById('keBar').style.height = (100 - pe) + '%';
      }, 50);
    }

    function stopSwing() {
      if(swingInterval) clearInterval(swingInterval);
    }
  