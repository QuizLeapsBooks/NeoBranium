window.addEventListener('load', () => {
      const preloader = document.getElementById('preloader');
      if(preloader) { setTimeout(() => { preloader.style.opacity = '0'; setTimeout(() => preloader.style.display = 'none', 500); }, 800); }
    });

    function sortItem(btn, type) {
      const pureBin = document.getElementById('pureItems');
      const mixBin = document.getElementById('mixItems');
      
      if(type === 'pure') {
        btn.style.background = '#bbf7d0';
        btn.style.borderColor = '#16a34a';
        pureBin.appendChild(btn);
      } else {
        btn.style.background = '#fecaca';
        btn.style.borderColor = '#dc2626';
        mixBin.appendChild(btn);
      }
      btn.onclick = null;
      btn.style.cursor = 'default';
      btn.disabled = true;
    }
  