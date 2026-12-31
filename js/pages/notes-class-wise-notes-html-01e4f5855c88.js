// Chapter data with URLs
    const chapters = [
      // Chemistry Chapters
      { id: 1, number: 1, title: "Chemical Reactions & Equations", subject: "Chemistry", url: "/Notes/10-CH1.html", topics: ["Balancing Equations", "Types of Reactions", "Redox", "Corrosion", "Rancidity"], description: "Balancing chemical equations, types of reactions (combination, decomposition, displacement, redox), corrosion and rancidity." },
      { id: 2, number: 2, title: "Acids, Bases and Salts", subject: "Chemistry", url: "/Notes/10-CH2.html", topics: ["pH Scale", "Neutralization", "Chlor-alkali", "Baking Soda", "Washing Soda", "POP"], description: "Properties of acids and bases, pH scale, neutralization reactions, important salts and their uses." },
      { id: 3, number: 3, title: "Metals and Non-metals", subject: "Chemistry", url: "/Notes/10-CH3.html", topics: ["Reactivity Series", "Ionic Compounds", "Metallurgy", "Roasting", "Calcination", "Alloys"], description: "Physical and chemical properties, reactivity series, extraction of metals, ionic compounds, corrosion prevention." },
      { id: 4, number: 4, title: "Carbon and its Compounds", subject: "Chemistry", url: "/Notes/10-CH4.html", topics: ["Covalent Bonding", "Catenation", "Hydrocarbons", "Homologous Series", "Soaps & Detergents"], description: "Covalent bonds, saturated and unsaturated hydrocarbons, functional groups, ethanol, ethanoic acid, soaps vs detergents." },
      
      // Biology Chapters
      { id: 5, number: 1, title: "Life Processes", subject: "Biology", url: "/Notes/10-BI1.html", topics: ["Nutrition", "Photosynthesis", "Respiration", "Double Circulation", "Excretion", "Nephron"], description: "Nutrition (autotrophic/heterotrophic), respiration (aerobic/anaerobic), transportation in humans and plants, excretion." },
      { id: 6, number: 2, title: "Control and Coordination", subject: "Biology", url: "/Notes/10-BI2.html", topics: ["Neuron", "Reflex Action", "Human Brain", "Plant Hormones", "Animal Hormones"], description: "Nervous system, reflex arc, brain structure, plant hormones (auxin, gibberellins), endocrine system." },
      { id: 7, number: 3, title: "How do Organisms Reproduce?", subject: "Biology", url: "/Notes/10-BI3.html", topics: ["Asexual Reproduction", "Sexual Reproduction", "Flower Structure", "Contraception"], description: "Asexual and sexual reproduction, flower structure, human reproductive system, contraception methods." },
      { id: 8, number: 4, title: "Heredity", subject: "Biology", url: "/Notes/10-BI4.html", topics: ["Mendel's Laws", "Monohybrid Cross", "Sex Determination", "Traits"], description: "Mendel's experiments, laws of inheritance, monohybrid cross, sex determination in humans." },
      { id: 9, number: 5, title: "Our Environment", subject: "Biology", url: "/Notes/10-BI5.html", topics: ["Ecosystem", "10% Law", "Biomagnification", "Ozone Depletion"], description: "Ecosystem components, food chain, 10% energy law, biomagnification, ozone layer depletion." },
      
      // Physics Chapters
      { id: 10, number: 1, title: "Light - Reflection and Refraction", subject: "Physics", url: "/Notes/10-PH1.html", topics: ["Mirror Formula", "Lens Formula", "Refractive Index", "Sign Convention"], description: "Laws of reflection, spherical mirrors, mirror formula, refraction, lens formula, power of lens." },
      { id: 11, number: 2, title: "The Human Eye and Colourful World", subject: "Physics", url: "/Notes/10-PH2.html", topics: ["Defects of Vision", "Dispersion", "Rainbow", "Scattering"], description: "Structure of human eye, defects of vision (myopia, hypermetropia), dispersion, rainbow formation, scattering of light." },
      { id: 12, number: 3, title: "Electricity", subject: "Physics", url: "/Notes/10-PH3.html", topics: ["Ohm's Law", "Resistance", "Series & Parallel", "Heating Effect", "Electric Power"], description: "Ohm's law, resistance and resistivity, series and parallel circuits, Joule's heating, electric power calculation." },
      { id: 13, number: 4, title: "Magnetic Effects of Electric Current", subject: "Physics", url: "/Notes/10-PH4.html", topics: ["Magnetic Field", "Solenoid", "Fleming's Rules", "Electric Motor", "Generator", "Domestic Circuits"], description: "Magnetic field lines, right-hand thumb rule, solenoid, electric motor, electromagnetic induction, generator, domestic circuits." }
    ];

    function renderChapters(filterText = '') {
      const chemistryGrid = document.getElementById('chemistryGrid');
      const biologyGrid = document.getElementById('biologyGrid');
      const physicsGrid = document.getElementById('physicsGrid');
      const emptyMessage = document.getElementById('emptyMessage');
      
      chemistryGrid.innerHTML = '';
      biologyGrid.innerHTML = '';
      physicsGrid.innerHTML = '';

      let filtered = chapters;
      if (filterText) {
        const searchLower = filterText.toLowerCase();
        filtered = chapters.filter(ch => 
          ch.title.toLowerCase().includes(searchLower) ||
          ch.subject.toLowerCase().includes(searchLower) ||
          ch.topics.some(t => t.toLowerCase().includes(searchLower)) ||
          ch.description.toLowerCase().includes(searchLower)
        );
      }

      if (filtered.length === 0) {
        emptyMessage.style.display = 'block';
        // Hide all sections
        document.getElementById('chemistry-section').style.display = 'none';
        document.getElementById('biology-section').style.display = 'none';
        document.getElementById('physics-section').style.display = 'none';
        return;
      } else {
        emptyMessage.style.display = 'none';
        document.getElementById('chemistry-section').style.display = 'block';
        document.getElementById('biology-section').style.display = 'block';
        document.getElementById('physics-section').style.display = 'block';
      }

      filtered.forEach(chapter => {
        const card = createChapterCard(chapter);
        if (chapter.subject === 'Chemistry') chemistryGrid.appendChild(card);
        else if (chapter.subject === 'Biology') biologyGrid.appendChild(card);
        else if (chapter.subject === 'Physics') physicsGrid.appendChild(card);
      });
    }

    function createChapterCard(chapter) {
      const card = document.createElement('a');
      card.className = 'chapter-card';
      card.href = chapter.url;
      card.innerHTML = `
        <div class="card-header">
          <h3>Ch ${chapter.number}: ${escapeHtml(chapter.title)}</h3>
          <span class="chapter-number">${chapter.subject}</span>
        </div>
        <div class="card-body">
          <div class="topics-list">
            ${chapter.topics.slice(0, 4).map(t => `<span class="topic-tag">${escapeHtml(t)}</span>`).join('')}
            ${chapter.topics.length > 4 ? '<span class="topic-tag">+ more</span>' : ''}
          </div>
          <p>${escapeHtml(chapter.description)}</p>
        </div>
        <div class="card-footer">
          <span class="read-link"><i class="fas fa-eye"></i> Read Full Notes <i class="fas fa-arrow-right"></i></span>
        </div>
      `;
      return card;
    }

    function escapeHtml(str) {
      if (!str) return '';
      return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
      });
    }

    // Search functionality
    const searchInput = document.getElementById('dirSearchInput');
    const clearBtn = document.getElementById('clearSearch');
    
    searchInput.addEventListener('input', function() {
      const value = this.value;
      if (value.length > 0) {
        clearBtn.style.display = 'block';
      } else {
        clearBtn.style.display = 'none';
      }
      renderChapters(value);
    });
    
    clearBtn.addEventListener('click', function() {
      searchInput.value = '';
      clearBtn.style.display = 'none';
      renderChapters('');
    });

    // Preloader
    window.addEventListener('load', () => {
      const preloader = document.getElementById('preloader');
      setTimeout(() => {
        if (preloader) {
          preloader.style.opacity = '0';
          setTimeout(() => preloader.style.display = 'none', 500);
        }
      }, 800);
      renderChapters('');
    });

    // Global search from header (if exists)
    const globalSearchInput = document.getElementById('globalSearchInput');
    if (globalSearchInput) {
      globalSearchInput.addEventListener('input', function() {
        if (searchInput) {
          searchInput.value = this.value;
          renderChapters(this.value);
          if (this.value.length > 0) {
            clearBtn.style.display = 'block';
          } else {
            clearBtn.style.display = 'none';
          }
        }
      });
    }
  