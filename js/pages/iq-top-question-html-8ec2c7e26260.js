const questions = [
    {
      id: 1,
      title: "A bullet of mass 20g moving at 200 m/s strikes a wooden block. Find block velocity and KE loss.",
      chapter: "Physics",
      class: "10",
      subject: "Science",
      difficulty: "Hard",
      solution: "<b>Given:</b><br>- Mass of bullet ($m_1$) = 20g = 0.02 kg<br>- Initial velocity of bullet ($u_1$) = 200 m/s<br>- Mass of wooden block ($m_2$) = 1 kg (assumed at rest, $u_2$ = 0)<br><br><b>1. Finding Common Velocity ($v$):</b><br>According to the law of conservation of momentum:<br>$$m_1 u_1 + m_2 u_2 = (m_1 + m_2) v$$<br>$$(0.02 \\times 200) + (1 \\times 0) = (0.02 + 1) v$$<br>$$4 = 1.02 v \\implies v = \\frac{4}{1.02} \\approx 3.92\\text{ m/s}$$<br><br><b>2. Finding Kinetic Energy Loss:</b><br>- Initial KE ($KE_i$) = $\\frac{1}{2} m_1 u_1^2 = \\frac{1}{2} (0.02) (200)^2 = 400\\text{ Joules}$<br>- Final KE ($KE_f$) = $\\frac{1}{2} (m_1 + m_2) v^2 = \\frac{1}{2} (1.02) (3.92)^2 \\approx 7.84\\text{ Joules}$<br>- Loss of KE = $KE_i - KE_f = 400 - 7.84 = 392.16\\text{ Joules}$"
    },
    {
      id: 2,
      title: "Explain double circulation in humans. Why is separation of oxygenated/deoxygenated blood necessary?",
      chapter: "Biology",
      class: "10",
      subject: "Science",
      difficulty: "Hard",
      solution: "<b>Double Circulation:</b><br>Blood flows through the heart twice during one complete cycle in the human body. It consists of two pathways:<br>1. <b>Pulmonary Circulation:</b> Deoxygenated blood is pumped from the right ventricle to the lungs for oxygenation and returns to the left atrium as oxygenated blood.<br>2. <b>Systemic Circulation:</b> Oxygenated blood is pumped from the left ventricle to all body parts and returns to the right atrium as deoxygenated blood.<br><br><b>Why Separation is Necessary:</b><br>- Separation of oxygenated and deoxygenated blood prevents mixing and guarantees a highly efficient supply of oxygen to the body tissues.<br>- This high level of oxygenation is critical for warm-blooded animals (like humans) to maintain a constant body temperature and meet their high energy demands."
    },
    {
      id: 3,
      title: "What is Ohm's Law? State the factors on which resistance of a conductor depends.",
      chapter: "Physics",
      class: "10",
      subject: "Science",
      difficulty: "Medium",
      solution: "<b>Ohm's Law:</b><br>The electric current ($I$) flowing through a metallic conductor is directly proportional to the potential difference ($V$) across its ends, provided its temperature and other physical conditions remain constant.<br>$$\\text{Mathematically: } V = I \\times R$$<br>Where $R$ is the constant of proportionality called resistance.<br><br><b>Factors Affecting Resistance ($R$):</b><br>1. <b>Length of Conductor ($l$):</b> $R$ is directly proportional to length ($R \\propto l$).<br>2. <b>Area of Cross-section ($A$):</b> $R$ is inversely proportional to cross-sectional area ($R \\propto \\frac{1}{A}$).<br>3. <b>Nature of Material:</b> Depends on the resistivity ($\\rho$) of the material.<br>4. <b>Temperature:</b> Resistance of metallic conductors increases with temperature."
    },
    {
      id: 4,
      title: "Define Redox reaction. Identify oxidized and reduced substances with example.",
      chapter: "Chemistry",
      class: "10",
      subject: "Science",
      difficulty: "Medium",
      solution: "<b>Redox Reaction:</b><br>A chemical reaction in which both oxidation (gain of oxygen or loss of hydrogen/electrons) and reduction (loss of oxygen or gain of hydrogen/electrons) occur simultaneously.<br><br><b>Example:</b><br>$$\\text{CuO} + \\text{H}_2 \\rightarrow \\text{Cu} + \\text{H}_2\\text{O}$$<br>- <b>Oxidized Substance:</b> $\\text{H}_2$ (gains oxygen to become $\\text{H}_2\\text{O}$)<br>- <b>Reduced Substance:</b> $\\text{CuO}$ (loses oxygen to become $\\text{Cu}$)<br>- <b>Oxidizing Agent:</b> $\\text{CuO}$ (provides oxygen)<br>- <b>Reducing Agent:</b> $\\text{H}_2$ (removes oxygen)"
    },
    {
      id: 5,
      title: "How is the sex of a child determined in humans?",
      chapter: "Biology",
      class: "10",
      subject: "Science",
      difficulty: "Medium",
      solution: "In humans, the sex of a child is determined genetically through sex chromosomes:<br><br>1. Humans have 23 pairs of chromosomes, where the 23rd pair determines sex.<br>2. <b>Females</b> carry a perfect pair of **XX** sex chromosomes.<br>3. <b>Males</b> carry a mismatched pair of **XY** sex chromosomes (one normal X and one short Y).<br>4. Egg cells produced by females always contain an **X** chromosome.<br>5. Sperm cells produced by males can contain either an **X** or a **Y** chromosome (50% chance each).<br>- If an X-carrying sperm fertilizes the egg, the zygote is **XX** (female child).<br>- If a Y-carrying sperm fertilizes the egg, the zygote is **XY** (male child).<br><br>Therefore, the genetic contribution of the father determines the sex of the child."
    },
    {
      id: 6,
      title: "If (x-2) is a factor of x³-3x²+kx+10, find k and all zeroes.",
      chapter: "Mathematics",
      class: "10",
      subject: "Mathematics",
      difficulty: "Hard",
      solution: "Let $p(x) = x^3 - 3x^2 + kx + 10$.<br><br><b>1. Finding $k$:</b><br>Since $(x-2)$ is a factor, by the Factor Theorem, $p(2) = 0$.<br>$$p(2) = 2^3 - 3(2^2) + k(2) + 10 = 0$$<br>$$8 - 12 + 2k + 10 = 0$$<br>$$6 + 2k = 0 \\implies 2k = -6 \\implies k = -3$$<br><br><b>2. Finding All Zeroes:</b><br>Substitute $k = -3$ to get $p(x) = x^3 - 3x^2 - 3x + 10$.<br>Divide $p(x)$ by $(x-2)$ using polynomial division:<br>$$x^3 - 3x^2 - 3x + 10 = (x-2)(x^2 - x - 5)$$<br>To find the remaining zeroes, solve $x^2 - x - 5 = 0$ using the quadratic formula:<br>$$x = \\frac{-(-1) \\pm \\sqrt{(-1)^2 - 4(1)(-5)}}{2(1)} = \\frac{1 \\pm \\sqrt{21}}{2}$$<br>Therefore, the three zeroes of the polynomial are: **2**, **$\\frac{1 + \\sqrt{21}}{2}$**, and **$\\frac{1 - \\sqrt{21}}{2}$**."
    },
    {
      id: 7,
      title: "Find the nature of roots of 2x²-4x+3=0 using discriminant.",
      chapter: "Mathematics",
      class: "10",
      subject: "Mathematics",
      difficulty: "Medium",
      solution: "Given quadratic equation: $2x^2 - 4x + 3 = 0$.<br>Comparing this with $ax^2 + bx + c = 0$, we have:<br>$a = 2$, $b = -4$, $c = 3$.<br><br><b>Finding Discriminant ($D$):</b><br>$$D = b^2 - 4ac$$<br>$$D = (-4)^2 - 4(2)(3)$$<br>$$D = 16 - 24 = -8$$<br><br><b>Conclusion on Nature of Roots:</b><br>- Since $D < 0$, the roots of the quadratic equation are **imaginary / non-real** (no real roots exist)."
    },
    {
      id: 8,
      title: "Prove that √2 is irrational.",
      chapter: "Mathematics",
      class: "10",
      subject: "Mathematics",
      difficulty: "Medium",
      solution: "Let us assume to the contrary that $\\sqrt{2}$ is rational.<br>Therefore, we can write $\\sqrt{2} = \\frac{p}{q}$ where $p$ and $q$ are co-prime integers and $q \\neq 0$.<br><br>1. Squaring both sides:<br>$$2 = \\frac{p^2}{q^2} \\implies p^2 = 2q^2 \\quad \\text{--- (Equation 1)}$$<br>This implies $p^2$ is divisible by 2, which means $p$ is also divisible by 2. Let $p = 2k$ for some integer $k$.<br><br>2. Substitute $p = 2k$ back into Equation 1:<br>$$(2k)^2 = 2q^2 \\implies 4k^2 = 2q^2 \\implies q^2 = 2k^2$$<br>This implies $q^2$ is divisible by 2, which means $q$ is also divisible by 2.<br><br>3. **Contradiction:** Since both $p$ and $q$ have 2 as a common factor, they are not co-prime. This contradicts our initial assumption that $p$ and $q$ are co-prime. Hence, $\\sqrt{2}$ is irrational."
    },
    {
      id: 9,
      title: "State Newton's three laws of motion with one example each.",
      chapter: "Physics",
      class: "9",
      subject: "Science",
      difficulty: "Medium",
      solution: "Newton's Laws of Motion explain the relationship between a body and the forces acting on it:<br><br>1. <b>First Law (Law of Inertia):</b> An object continues to be in a state of rest or of uniform motion in a straight line unless compelled to change that state by an applied unbalanced force.<br>- <i>Example:</i> Passengers jerk forward when a fast-moving bus suddenly applies brakes.<br><br>2. <b>Second Law:</b> The rate of change of momentum of an object is proportional to the applied unbalanced force in the direction of the force ($F = ma$).<br>- <i>Example:</i> A cricket fielder pulls their hands backward while catching a fast ball to increase time and reduce the impact force.<br><br>3. <b>Third Law:</b> To every action, there is always an equal and opposite reaction.<br>- <i>Example:</i> A gun recoils backward when a bullet is fired forward."
    },
    {
      id: 10,
      title: "2g CaCO₃ and Mg ribbon react with dil HCl. Write equations, find CO₂ volume at STP.",
      chapter: "Chemistry",
      class: "9",
      subject: "Science",
      difficulty: "Hard",
      solution: "<b>1. Chemical Equations:</b><br>- Calcium Carbonate reaction (produces $\\text{CO}_2$):<br>$$\\text{CaCO}_3 + 2\\text{HCl} \\rightarrow \\text{CaCl}_2 + \\text{H}_2\\text{O} + \\text{CO}_2 \\uparrow$$<br>- Magnesium reaction (produces $\\text{H}_2$, not $\\text{CO}_2$):<br>$$\\text{Mg} + 2\\text{HCl} \\rightarrow \\text{MgCl}_2 + \\text{H}_2 \\uparrow$$<br><br><b>2. Calculations for $\\text{CO}_2$ Volume:</b><br>- Molar mass of $\\text{CaCO}_3 = 40 + 12 + (3 \\times 16) = 100\\text{ g/mol}$.<br>- Moles of $\\text{CaCO}_3$ in $2\\text{ g}$:<br>$$\\text{Moles} = \\frac{2}{100} = 0.02\\text{ moles}$$<br>- From stoichiometry, 1 mole of $\\text{CaCO}_3$ produces 1 mole of $\\text{CO}_2$. So, 0.02 moles of $\\text{CaCO}_3$ yields 0.02 moles of $\\text{CO}_2$.<br>- Molar volume of any gas at STP = 22.4 Liters (or 22400 mL).<br>- Volume of $\\text{CO}_2$ produced:<br>$$\\text{Volume} = 0.02 \\times 22.4\\text{ L} = 0.448\\text{ L} = 448\\text{ mL}$$"
    },
    {
      id: 11,
      title: "Differentiate between aerobic and anaerobic respiration with examples.",
      chapter: "Biology",
      class: "9",
      subject: "Science",
      difficulty: "Medium",
      solution: "Aerobic and anaerobic respiration differ significantly based on oxygen usage and energy yield:<br><br><table class='table table-bordered'><thead class='table-light'><tr><th>Feature</th><th>Aerobic Respiration</th><th>Anaerobic Respiration</th></tr></thead><tbody><tr><td><b>Oxygen Requirement</b></td><td>Requires oxygen.</td><td>Occurs in the absence of oxygen.</td></tr><tr><td><b>Glucose Breakdown</b></td><td>Complete breakdown of glucose.</td><td>Incomplete breakdown of glucose.</td></tr><tr><td><b>End Products</b></td><td>Carbon dioxide, water, and energy.</td><td>Ethanol & $\\text{CO}_2$ (yeast) or Lactic acid (animal muscles).</td></tr><tr><td><b>Energy Yield</b></td><td>High (36-38 ATP per glucose).</td><td>Low (2 ATP per glucose).</td></tr><tr><td><b>Location</b></td><td>Cytoplasm & Mitochondria.</td><td>Cytoplasm only.</td></tr><tr><td><b>Examples</b></td><td>Plants, animals, humans.</td><td>Yeast, anaerobic bacteria, human muscle cells during rigorous exercise.</td></tr></tbody></table>"
    },
    {
      id: 12,
      title: "What are the postulates of Dalton's Atomic Theory? State its limitations.",
      chapter: "Chemistry",
      class: "9",
      subject: "Science",
      difficulty: "Easy",
      solution: "<b>Dalton's Atomic Theory Postulates:</b><br>1. All matter is made up of very tiny particles called atoms.<br>2. Atoms are indivisible particles, which cannot be created or destroyed in a chemical reaction.<br>3. Atoms of a given element are identical in mass and chemical properties.<br>4. Atoms of different elements have different masses and chemical properties.<br>5. Atoms combine in ratios of small whole numbers to form compounds.<br><br><b>Limitations of Dalton's Atomic Theory:</b><br>1. Atoms are not indivisible; they can be further divided into protons, neutrons, and electrons.<br>2. Atoms of the same element can have slightly different masses (known as <b>Isotopes</b>).<br>3. Atoms of different elements can have the same mass (known as <b>Isobars</b>)."
    },
    {
      id: 13,
      title: "Factorize: x³-23x²+142x-120",
      chapter: "Mathematics",
      class: "9",
      subject: "Mathematics",
      difficulty: "Hard",
      solution: "Let $p(x) = x^3 - 23x^2 + 142x - 120$.<br><br><b>1. Finding the first factor by Trial Method:</b><br>Let's check $p(1)$:<br>$$p(1) = 1^3 - 23(1^2) + 142(1) - 120 = 1 - 23 + 142 - 120 = 0$$<br>Since $p(1) = 0$, by the Factor Theorem, $(x-1)$ is a factor of $p(x)$.<br><br><b>2. Dividing the polynomial by $(x-1)$:</b><br>$$x^3 - 23x^2 + 142x - 120 = (x-1)(x^2 - 22x + 120)$$<br><br><b>3. Factorizing the quadratic quotient $x^2 - 22x + 120$:</b><br>We can split the middle term (-22x into -12x and -10x):<br>$$x^2 - 12x - 10x + 120 = x(x-12) - 10(x-12) = (x-10)(x-12)$$<br><br>Therefore, the completely factorized form is:<br>$$\\mathbf{(x-1)(x-10)(x-12)}$$"
    },
    {
      id: 14,
      title: "Prove that angles opposite to equal sides of an isosceles triangle are equal.",
      chapter: "Mathematics",
      class: "9",
      subject: "Mathematics",
      difficulty: "Medium",
      solution: "<b>Given:</b> An isosceles triangle $ABC$ in which $AB = AC$.<br><b>To Prove:</b> $\\angle B = \\angle C$.<br><br><b>Construction:</b><br>Draw the bisector of $\\angle A$, letting it intersect the side $BC$ at point $D$ (i.e., $\\angle BAD = \\angle CAD$).<br><br><b>Proof:</b><br>In $\\triangle ABD$ and $\\triangle ACD$:<br>1. $AB = AC$ (Given)<br>2. $\\angle BAD = \\angle CAD$ (By construction)<br>3. $AD = AD$ (Common side)<br><br>Therefore, by the **SAS Congruence Criterion**:<br>$$\\triangle ABD \\cong \\triangle ACD$$<br>Consequently, by **CPCT** (Corresponding Parts of Congruent Triangles):<br>$$\\angle B = \\angle C$$<br>*(Hence Proved)*"
    },
    {
      id: 15,
      title: "Find the area of triangle with vertices A(1,2), B(4,0), C(0,3) using coordinate geometry.",
      chapter: "Mathematics",
      class: "9",
      subject: "Mathematics",
      difficulty: "Medium",
      solution: "Let the coordinates of the vertices be:<br>$(x_1, y_1) = (1, 2)$<br>$(x_2, y_2) = (4, 0)$<br>$(x_3, y_3) = (0, 3)$<br><br><b>Area Formula for a Triangle:</b><br>$$\\text{Area} = \\frac{1}{2} \\lvert x_1(y_2 - y_3) + x_2(y_3 - y_1) + x_3(y_1 - y_2) \\rvert$$<br><br><b>Substituting the values:</b><br>$$\\text{Area} = \\frac{1}{2} \\lvert 1(0 - 3) + 4(3 - 2) + 0(2 - 0) \\rvert$$<br>$$\\text{Area} = \\frac{1}{2} \\lvert 1(-3) + 4(1) + 0 \\rvert$$<br>$$\\text{Area} = \\frac{1}{2} \\lvert -3 + 4 \\rvert = \\frac{1}{2} \\lvert 1 \\rvert = 0.5\\text{ square units}$$<br><br>Thus, the area of the triangle is **0.5 square units**."
    }
  ];

  let currentFilters = {
    class: 'all',
    subject: 'all',
    search: ''
  };

  function renderQuestions() {
    const container = document.getElementById('questionsContainer');
    const filtered = questions.filter(q => {
      const matchesClass = currentFilters.class === 'all' || q.class === currentFilters.class;
      const matchesSubject = currentFilters.subject === 'all' || q.subject === currentFilters.subject;
      const matchesSearch = q.title.toLowerCase().includes(currentFilters.search.toLowerCase()) ||
        q.chapter.toLowerCase().includes(currentFilters.search.toLowerCase());
      return matchesClass && matchesSubject && matchesSearch;
    });

    if (filtered.length === 0) {
      container.innerHTML = '<div class="no-results">No questions found matching your criteria. Try adjusting filters.</div>';
      return;
    }

    container.innerHTML = filtered.map(q => `
        <div class="q-card animate__animated animate__fadeIn" data-fn="openSolution" data-args="[${q.id}]">
          <div class="q-card-header">
            <span class="q-tag ${q.subject.toLowerCase() === 'science' ? 'science' : 'math'}">${q.subject} • Class ${q.class}</span>
            <span class="difficulty-tag ${q.difficulty.toLowerCase()}">${q.difficulty}</span>
          </div>
          <h3 class="q-title">${q.title}</h3>
          <div class="q-card-footer">
            <span class="q-chapter"><i class="far fa-folder-open"></i> ${q.chapter}</span>
            <button class="important-btn" onclick="toggleImportant(event, this)"><i class="far fa-star"></i></button>
          </div>
        </div>
      `).join('');
  }

  function setFilter(btn) {
    const type = btn.dataset.type;
    const value = btn.dataset.value;

    // Update UI
    btn.parentElement.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // Update Logic
    currentFilters[type] = value;
    renderQuestions();
  }

  function handleSearch() {
    currentFilters.search = document.getElementById('globalSearch').value;
    renderQuestions();
  }

  function openSolution(id) {
    const q = questions.find(item => item.id === id);
    if (!q) return;

    document.getElementById('modalTag').textContent = `${q.subject} • Class ${q.class} • ${q.chapter}`;
    document.getElementById('modalTag').className = `q-tag ${q.subject.toLowerCase() === 'science' ? 'science' : 'math'}`;
    document.getElementById('modalDifficulty').textContent = q.difficulty;
    document.getElementById('modalDifficulty').className = `difficulty-tag ${q.difficulty.toLowerCase()}`;
    document.getElementById('modalTitle').textContent = q.title;
    document.getElementById('modalSolution').innerHTML = q.solution;

    const modal = document.getElementById('solutionModal');
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function closeSolution() {
    document.getElementById('solutionModal').style.display = 'none';
    document.body.style.overflow = 'auto';
  }

  function toggleImportant(e, btn) {
    e.stopPropagation();
    const icon = btn.querySelector('i');
    icon.classList.toggle('fas');
    icon.classList.toggle('far');
    btn.classList.toggle('starred');
  }

  function copySolution() {
    const title = document.getElementById('modalTitle').textContent;
    const solution = document.getElementById('modalSolution').innerText;
    navigator.clipboard.writeText(`${title}\n\nSolution:\n${solution}`).then(() => {
      const btn = document.querySelector('.modal-actions .btn-secondary');
      const originalText = btn.innerHTML;
      btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
      setTimeout(() => btn.innerHTML = originalText, 2000);
    });
  }

  // Close modal on escape or outside click
  window.onclick = function (event) {
    if (event.target == document.getElementById('solutionModal')) {
      closeSolution();
    }
  }
  window.onkeydown = function (e) {
    if (e.key === 'Escape') closeSolution();
  }

  // Preloader logic
  window.addEventListener('load', () => {
    const preloader = document.getElementById('preloader');
    setTimeout(() => {
      if (preloader) {
        preloader.style.opacity = '0';
        setTimeout(() => preloader.style.display = 'none', 500);
      }
    }, 1000);
    renderQuestions();
  });
