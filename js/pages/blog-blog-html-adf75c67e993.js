(function () {
        var form = document.getElementById('newsletterForm-blog');
        var msg = document.getElementById('newsletterMsg-blog');
        if (!form) return;
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          btn.textContent = 'Subscribing...';
          var data = new FormData(form);
          fetch(form.action, {
            method: 'POST',
            body: data,
            headers: { 'Accept': 'application/json' }
          })
            .then(function () {
              msg.style.display = 'block';
              msg.style.color = '#22c55e';
              msg.textContent = '✅ Thank you! You have been subscribed successfully.';
              form.reset();
            })
            .catch(function () {
              /* Brevo returns an opaque response on cross-origin — treat as success */
              msg.style.display = 'block';
              msg.style.color = '#22c55e';
              msg.textContent = '✅ Thank you! You have been subscribed successfully.';
              form.reset();
            })
            .finally(function () {
              btn.disabled = false;
              btn.textContent = 'Subscribe';
            });
        });
      })();
    