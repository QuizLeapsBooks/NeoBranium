function updateCalc() {
            let a = parseFloat(document.getElementById('aRange').value);
            let b = parseFloat(document.getElementById('bRange').value);
            let c = parseFloat(document.getElementById('cRange').value);

            document.getElementById('aVal').innerText = a;
            document.getElementById('bVal').innerText = b;
            document.getElementById('cVal').innerText = c;

            // Build equation string
            let eqStr = '';
            if (a === 1) eqStr += 'x²';
            else if (a === -1) eqStr += '−x²';
            else if (a !== 0) eqStr += a + 'x²';

            if (b > 0) eqStr += ' + ' + b + 'x';
            else if (b < 0) eqStr += ' − ' + Math.abs(b) + 'x';

            if (c > 0) eqStr += ' + ' + c;
            else if (c < 0) eqStr += ' − ' + Math.abs(c);

            eqStr += ' = 0';
            document.getElementById('eqDisplay').innerText = eqStr;

            // Discriminant
            let D = b*b - 4*a*c;
            document.getElementById('discDisplay').innerText = D.toFixed(2);

            // Nature and Roots
            let nature = '';
            let rootsStr = '';
            if (D > 0) {
                nature = 'Two distinct real roots';
                let r1 = (-b + Math.sqrt(D)) / (2*a);
                let r2 = (-b - Math.sqrt(D)) / (2*a);
                rootsStr = 'x = ' + r1.toFixed(2) + ', ' + r2.toFixed(2);
            } else if (D === 0) {
                nature = 'Two equal real roots';
                let r = -b / (2*a);
                rootsStr = 'x = ' + r.toFixed(2) + ' (repeated)';
            } else {
                nature = 'No real roots (imaginary)';
                rootsStr = 'No real roots';
            }
            document.getElementById('natureDisplay').innerText = nature;
            document.getElementById('rootsDisplay').innerText = rootsStr;
        }

        document.getElementById('aRange').oninput = updateCalc;
        document.getElementById('bRange').oninput = updateCalc;
        document.getElementById('cRange').oninput = updateCalc;
        updateCalc();
    