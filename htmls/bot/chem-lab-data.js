/**
 * NeoMind Virtual Chemistry Lab — Reviewed Educational Reaction Registry
 * Pure, dependency-free module shared between browser rendering and Node tests.
 *
 * SAFETY & ACCURACY:
 * - Only scientifically reviewed, educationally appropriate demonstrations are interactive.
 * - No operational quantities, concentrations, or hazardous procedures are provided.
 * - Unsupported or potentially hazardous reactions fall back to a safe conceptual view.
 */

export const HAZARDOUS_KEYWORDS = [
  'explosive', 'detonator', 'nitroglycerin', 'tnt', 'rdx', 'petn', 'azide',
  'cyanide', 'phosgene', 'mustard gas', 'sarin', 'ricin', 'thermite',
  'chlorine gas', 'white phosphorus', 'hydrofluoric', 'aqua regia',
  'potassium chlorate', 'picric', 'peroxide acetone', 'tatp', 'methamphetamine'
];

export const CHEM_LAB_REACTIONS = {
  zn_hcl: {
    id: 'zn_hcl',
    title: 'Zinc + Dilute Hydrochloric Acid',
    category: 'Single Displacement & Gas Evolution',
    equation: 'Zn(s) + 2HCl(aq) → ZnCl₂(aq) + H₂(g)',
    reactants: [
      { formula: 'Zn', state: '(s)', name: 'Zinc granules', role: 'solid', color: '#94a3b8' },
      { formula: '2HCl', state: '(aq)', name: 'Dilute Hydrochloric Acid', role: 'liquid', color: 'rgba(186, 230, 253, 0.42)' }
    ],
    products: [
      { formula: 'ZnCl₂', state: '(aq)', name: 'Zinc Chloride', role: 'liquid', color: 'rgba(224, 242, 254, 0.45)' },
      { formula: 'H₂', state: '(g)', name: 'Hydrogen Gas', role: 'gas', color: '#e2e8f0' }
    ],
    apparatus: ['test_tube', 'beaker', 'gas_collector', 'thermometer', 'stand'],
    effects: {
      gas: { formula: 'H₂(g)', name: 'Hydrogen gas', color: '#e2e8f0' },
      colourChange: null,
      precipitate: null,
      heating: { required: false, thermalType: 'exothermic', initialTemp: 25, peakTemp: 34 },
      dissolution: { solidName: 'Zn(s)', solidColor: '#94a3b8' }
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'A clean test tube is mounted on a laboratory stand with a gas delivery tube leading to an inverted collection cylinder.' },
      { title: 'Reactants Introduced', summary: 'Dilute hydrochloric acid is poured onto zinc granules inside the test tube.' },
      { title: 'Reaction Begins', summary: 'Zinc atoms lose electrons (oxidation) while hydrogen ions (H⁺) gain electrons (reduction) at the metal surface.' },
      { title: 'Observable Changes', summary: 'Rapid effervescence occurs as colourless H₂ gas bubbles rise through the liquid and collect in the inverted tube. The test tube feels slightly warm (exothermic).' },
      { title: 'Products Form', summary: 'Zinc gradually dissolves to form aqueous zinc chloride (ZnCl₂) while hydrogen gas accumulates.' },
      { title: 'Final Observations', summary: 'Reaction completes when zinc or acid is consumed, leaving a clear colourless ZnCl₂(aq) solution and collected H₂(g).' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Zn', color: '#94a3b8', r: 16, count: 2 },
        { label: 'H⁺', color: '#f8fafc', r: 9, count: 4 },
        { label: 'Cl⁻', color: '#22c55e', r: 13, count: 4 }
      ],
      productAtoms: [
        { label: 'Zn²⁺', color: '#94a3b8', r: 15, count: 2 },
        { label: 'Cl⁻', color: '#22c55e', r: 13, count: 4 },
        { label: 'H₂', color: '#38bdf8', r: 11, count: 2, bonded: true }
      ],
      explanation: 'Each Zn atom transfers 2 electrons to two H⁺ ions: Zn → Zn²⁺ + 2e⁻ and 2H⁺ + 2e⁻ → H₂(g).'
    },
    safetyNote: 'Virtual simulation only. Hydrogen gas is flammable in real laboratories; standard school demonstrations use small quantities with eye protection and no open flames nearby.'
  },

  agno3_nacl: {
    id: 'agno3_nacl',
    title: 'Silver Nitrate + Sodium Chloride',
    category: 'Double Displacement & Precipitation',
    equation: 'AgNO₃(aq) + NaCl(aq) → AgCl(s)↓ + NaNO₃(aq)',
    reactants: [
      { formula: 'AgNO₃', state: '(aq)', name: 'Silver Nitrate', role: 'liquid', color: 'rgba(226, 232, 240, 0.38)' },
      { formula: 'NaCl', state: '(aq)', name: 'Sodium Chloride', role: 'liquid', color: 'rgba(186, 230, 253, 0.38)' }
    ],
    products: [
      { formula: 'AgCl', state: '(s)', name: 'Silver Chloride (precipitate)', role: 'precipitate', color: '#f8fafc' },
      { formula: 'NaNO₃', state: '(aq)', name: 'Sodium Nitrate', role: 'liquid', color: 'rgba(226, 232, 240, 0.40)' }
    ],
    apparatus: ['beaker', 'test_tube', 'dropper'],
    effects: {
      gas: null,
      colourChange: { initialColor: 'rgba(203, 213, 225, 0.40)', finalColor: 'rgba(241, 245, 249, 0.65)', explanation: 'Solution turns milky white due to suspended insoluble AgCl particles.' },
      precipitate: { formula: 'AgCl(s)', name: 'White curdy Silver Chloride', color: '#f8fafc' },
      heating: null,
      dissolution: null
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Two clear colourless solutions—AgNO₃(aq) and NaCl(aq)—are prepared in separate glass vessels.' },
      { title: 'Reactants Introduced', summary: 'Sodium chloride solution is poured into the test tube containing silver nitrate solution.' },
      { title: 'Reaction Begins', summary: 'Aqueous Ag⁺ and Cl⁻ ions collide and exchange partners via double displacement.' },
      { title: 'Observable Changes', summary: 'An immediate white curdy cloud of insoluble silver chloride (AgCl) forms throughout the liquid.' },
      { title: 'Products Form', summary: 'Dense AgCl(s) particles gradually settle under gravity to form a white precipitate layer at the bottom.' },
      { title: 'Final Observations', summary: 'White AgCl(s) rests at the base beneath a clear aqueous sodium nitrate (NaNO₃) supernatant.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Ag⁺', color: '#cbd5e1', r: 15, count: 2 },
        { label: 'NO₃⁻', color: '#60a5fa', r: 13, count: 2 },
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'Cl⁻', color: '#4ade80', r: 13, count: 2 }
      ],
      productAtoms: [
        { label: 'AgCl', color: '#f8fafc', r: 16, count: 2, bonded: true },
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'NO₃⁻', color: '#60a5fa', r: 13, count: 2 }
      ],
      explanation: 'Ag⁺ and Cl⁻ ions have a strong lattice attraction and precipitate as insoluble AgCl(s), while Na⁺ and NO₃⁻ remain spectator ions in solution.'
    },
    safetyNote: 'Virtual simulation only. Silver nitrate can stain skin and clothing in real labs.'
  },

  fe_cuso4: {
    id: 'fe_cuso4',
    title: 'Iron + Copper(II) Sulfate',
    category: 'Single Displacement & Colour Change',
    equation: 'Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s)',
    reactants: [
      { formula: 'Fe', state: '(s)', name: 'Iron', role: 'solid', color: '#64748b' },
      { formula: 'CuSO₄', state: '(aq)', name: 'Copper(II) Sulfate', role: 'liquid', color: 'rgba(37, 99, 235, 0.58)' }
    ],
    products: [
      { formula: 'FeSO₄', state: '(aq)', name: 'Iron(II) Sulfate', role: 'liquid', color: 'rgba(134, 239, 172, 0.48)' },
      { formula: 'Cu', state: '(s)', name: 'Copper', role: 'precipitate', color: '#c2410c' }
    ],
    apparatus: ['beaker', 'test_tube', 'stand'],
    effects: {
      gas: null,
      colourChange: {
        initialColor: 'rgba(37, 99, 235, 0.58)',
        finalColor: 'rgba(134, 239, 172, 0.48)',
        explanation: 'Blue Cu²⁺(aq) ions are replaced by pale green Fe²⁺(aq) ions.'
      },
      precipitate: { formula: 'Cu(s)', name: 'Reddish-brown Copper deposit', color: '#c2410c' },
      heating: null,
      dissolution: { solidName: 'Fe(s)', solidColor: '#64748b' }
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'A test tube holds bright blue aqueous copper(II) sulfate (CuSO₄) beside a clean iron sample.' },
      { title: 'Reactants Introduced', summary: 'The iron sample is introduced into the blue CuSO₄(aq) solution.' },
      { title: 'Reaction Begins', summary: 'Being higher in the reactivity series, iron displaces copper from copper(II) sulfate.' },
      { title: 'Observable Changes', summary: 'The blue solution gradually fades to pale green while reddish-brown copper metal deposits.' },
      { title: 'Products Form', summary: 'Aqueous iron(II) sulfate (FeSO₄) forms in solution and solid copper accumulates.' },
      { title: 'Final Observations', summary: 'Pale green FeSO₄(aq) solution with a reddish-brown Cu(s) coating/deposit.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Fe', color: '#64748b', r: 15, count: 2 },
        { label: 'Cu²⁺', color: '#3b82f6', r: 15, count: 2 },
        { label: 'SO₄²⁻', color: '#f59e0b', r: 14, count: 2 }
      ],
      productAtoms: [
        { label: 'Fe²⁺', color: '#4ade80', r: 15, count: 2 },
        { label: 'SO₄²⁻', color: '#f59e0b', r: 14, count: 2 },
        { label: 'Cu', color: '#ea580c', r: 15, count: 2 }
      ],
      explanation: 'Iron atoms oxidize (Fe → Fe²⁺ + 2e⁻) and copper ions reduce (Cu²⁺ + 2e⁻ → Cu(s)).'
    },
    safetyNote: 'Virtual simulation only. Copper(II) sulfate is a mild irritant; wash hands after handling in real labs.'
  },

  hcl_naoh: {
    id: 'hcl_naoh',
    title: 'Hydrochloric Acid + Sodium Hydroxide (Neutralization)',
    category: 'Acid–Base Neutralization (Exothermic)',
    equation: 'HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)',
    reactants: [
      { formula: 'HCl', state: '(aq)', name: 'Hydrochloric Acid (with indicator)', role: 'liquid', color: 'rgba(239, 68, 68, 0.45)' },
      { formula: 'NaOH', state: '(aq)', name: 'Sodium Hydroxide', role: 'liquid', color: 'rgba(186, 230, 253, 0.40)' }
    ],
    products: [
      { formula: 'NaCl', state: '(aq)', name: 'Sodium Chloride', role: 'liquid', color: 'rgba(34, 197, 94, 0.42)' },
      { formula: 'H₂O', state: '(l)', name: 'Water', role: 'liquid', color: 'rgba(186, 230, 253, 0.42)' }
    ],
    apparatus: ['conical_flask', 'beaker', 'dropper', 'thermometer'],
    effects: {
      gas: null,
      colourChange: {
        initialColor: 'rgba(239, 68, 68, 0.48)',
        finalColor: 'rgba(34, 197, 94, 0.45)',
        explanation: 'Universal indicator shifts from acidic red to neutral green (pH 7) as H⁺ and OH⁻ neutralize.'
      },
      precipitate: null,
      heating: { required: false, thermalType: 'exothermic', initialTemp: 24, peakTemp: 33 },
      dissolution: null
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'A conical flask contains dilute HCl(aq) tinted red by universal indicator, with a thermometer monitoring temperature.' },
      { title: 'Reactants Introduced', summary: 'Aqueous NaOH is added into the conical flask.' },
      { title: 'Reaction Begins', summary: 'H⁺ ions from the acid combine with OH⁻ ions from the base to form water.' },
      { title: 'Observable Changes', summary: 'The indicator shifts smoothly toward neutral green (pH 7) and the thermometer rises, showing heat release.' },
      { title: 'Products Form', summary: 'Neutral aqueous sodium chloride (NaCl) and water (H₂O) are produced.' },
      { title: 'Final Observations', summary: 'A neutral green solution at pH 7 with an exothermic temperature rise.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'H⁺', color: '#ef4444', r: 9, count: 2 },
        { label: 'Cl⁻', color: '#4ade80', r: 13, count: 2 },
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'OH⁻', color: '#38bdf8', r: 13, count: 2 }
      ],
      productAtoms: [
        { label: 'H₂O', color: '#38bdf8', r: 13, count: 2, bonded: true },
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'Cl⁻', color: '#4ade80', r: 13, count: 2 }
      ],
      explanation: 'Net ionic equation: H⁺(aq) + OH⁻(aq) → H₂O(l). Forming O–H bonds releases enthalpy (exothermic).'
    },
    safetyNote: 'Virtual simulation only. Acids and bases are corrosive; real-world work requires eye protection and lab supervision.'
  },

  caco3_heat: {
    id: 'caco3_heat',
    title: 'Thermal Decomposition of Calcium Carbonate',
    category: 'Thermal Decomposition (Endothermic)',
    equation: 'CaCO₃(s) → CaO(s) + CO₂(g)',
    reactants: [
      { formula: 'CaCO₃', state: '(s)', name: 'Calcium Carbonate', role: 'solid', color: '#e2e8f0' }
    ],
    products: [
      { formula: 'CaO', state: '(s)', name: 'Calcium Oxide (Quicklime)', role: 'solid', color: '#cbd5e1' },
      { formula: 'CO₂', state: '(g)', name: 'Carbon Dioxide', role: 'gas', color: '#94a3b8' }
    ],
    apparatus: ['test_tube', 'burner', 'gas_collector', 'thermometer', 'stand'],
    effects: {
      gas: { formula: 'CO₂(g)', name: 'Carbon Dioxide gas', color: '#cbd5e1' },
      colourChange: null,
      precipitate: null,
      heating: { required: true, thermalType: 'endothermic', initialTemp: 25, peakTemp: 825 },
      dissolution: null
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Solid calcium carbonate (CaCO₃) sits in a heat-resistant test tube above a virtual burner with a gas delivery tube.' },
      { title: 'Heating Applied', summary: 'The virtual heating source is turned on, transferring thermal energy into CaCO₃(s).' },
      { title: 'Reaction Begins', summary: 'At high temperature, carbonate bonds break in an endothermic decomposition reaction.' },
      { title: 'Observable Changes', summary: 'Colourless CO₂(g) gas evolves and travels into the gas collection apparatus.' },
      { title: 'Products Form', summary: 'Solid calcium oxide (CaO) remains in the tube while CO₂(g) collects.' },
      { title: 'Final Observations', summary: 'Thermal decomposition yields CaO(s) residue and gaseous CO₂(g).' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Ca²⁺', color: '#94a3b8', r: 15, count: 2 },
        { label: 'CO₃²⁻', color: '#f8fafc', r: 16, count: 2 }
      ],
      productAtoms: [
        { label: 'CaO', color: '#cbd5e1', r: 15, count: 2, bonded: true },
        { label: 'CO₂', color: '#38bdf8', r: 14, count: 2, bonded: true }
      ],
      explanation: 'Heat supplies the energy needed to break one C–O bond in CO₃²⁻, releasing CO₂(g) and leaving CaO(s).'
    },
    safetyNote: 'Virtual simulation only. High-temperature heating of solids is hazardous and requires specialized lab equipment.'
  },

  nahco3_ch3cooh: {
    id: 'nahco3_ch3cooh',
    title: 'Sodium Bicarbonate + Acetic Acid (Endothermic Effervescence)',
    category: 'Acid–Carbonate & Endothermic Reaction',
    equation: 'NaHCO₃(s) + CH₃COOH(aq) → CH₃COONa(aq) + H₂O(l) + CO₂(g)',
    reactants: [
      { formula: 'NaHCO₃', state: '(s)', name: 'Sodium Bicarbonate', role: 'solid', color: '#f8fafc' },
      { formula: 'CH₃COOH', state: '(aq)', name: 'Acetic Acid', role: 'liquid', color: 'rgba(186, 230, 253, 0.42)' }
    ],
    products: [
      { formula: 'CH₃COONa', state: '(aq)', name: 'Sodium Acetate', role: 'liquid', color: 'rgba(224, 242, 254, 0.45)' },
      { formula: 'CO₂', state: '(g)', name: 'Carbon Dioxide', role: 'gas', color: '#e2e8f0' }
    ],
    apparatus: ['conical_flask', 'beaker', 'gas_collector', 'thermometer'],
    effects: {
      gas: { formula: 'CO₂(g)', name: 'Carbon Dioxide gas', color: '#e2e8f0' },
      colourChange: null,
      precipitate: null,
      heating: { required: false, thermalType: 'endothermic', initialTemp: 24, peakTemp: 15 },
      dissolution: { solidName: 'NaHCO₃(s)', solidColor: '#f8fafc' }
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Sodium bicarbonate powder sits in a conical flask with a thermometer at room temperature.' },
      { title: 'Reactants Introduced', summary: 'Acetic acid is poured into the conical flask.' },
      { title: 'Reaction Begins', summary: 'Acid-base reaction forms carbonic acid (H₂CO₃), which rapidly decomposes into H₂O and CO₂.' },
      { title: 'Observable Changes', summary: 'Vigorous CO₂ bubbles fizz upward while the thermometer drops—heat is absorbed from the surroundings (endothermic).' },
      { title: 'Products Form', summary: 'Solid dissolves into aqueous sodium acetate as CO₂ gas escapes.' },
      { title: 'Final Observations', summary: 'Clear cool solution of CH₃COONa(aq) with CO₂(g) collected.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'HCO₃⁻', color: '#cbd5e1', r: 15, count: 2 },
        { label: 'H⁺', color: '#ef4444', r: 9, count: 2 }
      ],
      productAtoms: [
        { label: 'Na⁺', color: '#a78bfa', r: 12, count: 2 },
        { label: 'H₂O', color: '#38bdf8', r: 13, count: 2, bonded: true },
        { label: 'CO₂', color: '#94a3b8', r: 14, count: 2, bonded: true }
      ],
      explanation: 'Proton transfer forms H₂CO₃, which splits into H₂O(l) and CO₂(g) while absorbing thermal energy.'
    },
    safetyNote: 'Virtual simulation only. Do not seal containers during gas-evolving reactions in real life.'
  },

  ki_pbno3: {
    id: 'ki_pbno3',
    title: 'Potassium Iodide + Lead(II) Nitrate',
    category: 'Double Displacement & Precipitation',
    equation: '2KI(aq) + Pb(NO₃)₂(aq) → PbI₂(s)↓ + 2KNO₃(aq)',
    reactants: [
      { formula: '2KI', state: '(aq)', name: 'Potassium Iodide', role: 'liquid', color: 'rgba(226, 232, 240, 0.36)' },
      { formula: 'Pb(NO₃)₂', state: '(aq)', name: 'Lead(II) Nitrate', role: 'liquid', color: 'rgba(186, 230, 253, 0.38)' }
    ],
    products: [
      { formula: 'PbI₂', state: '(s)', name: 'Lead(II) Iodide', role: 'precipitate', color: '#facc15' },
      { formula: '2KNO₃', state: '(aq)', name: 'Potassium Nitrate', role: 'liquid', color: 'rgba(254, 249, 195, 0.35)' }
    ],
    apparatus: ['beaker', 'test_tube', 'dropper'],
    effects: {
      gas: null,
      colourChange: {
        initialColor: 'rgba(203, 213, 225, 0.38)',
        finalColor: 'rgba(254, 240, 138, 0.52)',
        explanation: 'Bright yellow PbI₂ crystals nucleate immediately upon mixing.'
      },
      precipitate: { formula: 'PbI₂(s)', name: 'Bright yellow Lead(II) Iodide', color: '#facc15' },
      heating: null,
      dissolution: null
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Two colourless aqueous solutions, KI(aq) and Pb(NO₃)₂(aq), are ready.' },
      { title: 'Reactants Introduced', summary: 'Potassium iodide is poured into lead(II) nitrate.' },
      { title: 'Reaction Begins', summary: 'Pb²⁺ and I⁻ ions combine via double displacement.' },
      { title: 'Observable Changes', summary: 'A vivid yellow cloud of insoluble PbI₂(s) appears throughout the vessel.' },
      { title: 'Products Form', summary: 'Yellow PbI₂(s) crystals settle downward to the bottom.' },
      { title: 'Final Observations', summary: 'Dense yellow PbI₂(s) precipitate beneath clear KNO₃(aq) solution.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Pb²⁺', color: '#94a3b8', r: 16, count: 1 },
        { label: 'I⁻', color: '#a855f7', r: 14, count: 2 },
        { label: 'K⁺', color: '#f472b6', r: 12, count: 2 }
      ],
      productAtoms: [
        { label: 'PbI₂', color: '#facc15', r: 17, count: 1, bonded: true },
        { label: 'K⁺', color: '#f472b6', r: 12, count: 2 }
      ],
      explanation: 'Pb²⁺ + 2I⁻ → PbI₂(s) forms an insoluble yellow ionic crystal lattice.'
    },
    safetyNote: 'Virtual simulation only. Lead compounds are toxic and require strict disposal protocols in real laboratories.'
  },

  cuso4_hydration: {
    id: 'cuso4_hydration',
    title: 'Dehydration of Hydrated Copper(II) Sulfate',
    category: 'Reversible Heating & Crystallization',
    equation: 'CuSO₄·5H₂O(s) ⇌ CuSO₄(s) + 5H₂O(g)',
    reactants: [
      { formula: 'CuSO₄·5H₂O', state: '(s)', name: 'Blue Hydrated Copper(II) Sulfate', role: 'solid', color: '#2563eb' }
    ],
    products: [
      { formula: 'CuSO₄', state: '(s)', name: 'White Anhydrous Copper(II) Sulfate', role: 'solid', color: '#f1f5f9' },
      { formula: '5H₂O', state: '(g)', name: 'Water Vapour', role: 'gas', color: '#bae6fd' }
    ],
    apparatus: ['test_tube', 'burner', 'thermometer', 'stand'],
    effects: {
      gas: { formula: 'H₂O(g)', name: 'Water vapour', color: '#bae6fd' },
      colourChange: {
        initialColor: 'rgba(37, 99, 235, 0.72)',
        finalColor: 'rgba(241, 245, 249, 0.85)',
        explanation: 'Loss of water of crystallization changes blue CuSO₄·5H₂O to white anhydrous CuSO₄.'
      },
      precipitate: null,
      heating: { required: true, thermalType: 'endothermic', initialTemp: 25, peakTemp: 250 },
      dissolution: null
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Blue crystalline CuSO₄·5H₂O sits in a dry test tube mounted above a virtual burner.' },
      { title: 'Heating Applied', summary: 'Gentle heating begins, raising the crystal temperature.' },
      { title: 'Reaction Begins', summary: 'Water molecules coordinated to Cu²⁺ ions gain enough energy to escape.' },
      { title: 'Observable Changes', summary: 'Steam rises from the tube as the blue crystals turn white.' },
      { title: 'Products Form', summary: 'White anhydrous CuSO₄(s) powder remains in the tube.' },
      { title: 'Final Observations', summary: 'Complete dehydration leaves white CuSO₄(s); adding water reverses the colour back to blue.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Cu²⁺·5H₂O', color: '#3b82f6', r: 17, count: 2 },
        { label: 'SO₄²⁻', color: '#f59e0b', r: 14, count: 2 }
      ],
      productAtoms: [
        { label: 'Cu²⁺', color: '#e2e8f0', r: 14, count: 2 },
        { label: 'SO₄²⁻', color: '#f59e0b', r: 14, count: 2 },
        { label: 'H₂O', color: '#38bdf8', r: 11, count: 4, bonded: true }
      ],
      explanation: 'Removing coordinated water ligands changes the d-orbital splitting of Cu²⁺, shifting absorption and turning the salt white.'
    },
    safetyNote: 'Virtual simulation only. Heating glassware requires heat-resistant borosilicate glass and supervision.'
  },

  caco3_hcl: {
    id: 'caco3_hcl',
    title: 'Calcium Carbonate + Dilute Hydrochloric Acid',
    category: 'Acid–Carbonate & Gas Evolution',
    equation: 'CaCO₃(s) + 2HCl(aq) → CaCl₂(aq) + H₂O(l) + CO₂(g)',
    reactants: [
      { formula: 'CaCO₃', state: '(s)', name: 'Calcium Carbonate (Marble chips)', role: 'solid', color: '#e2e8f0' },
      { formula: '2HCl', state: '(aq)', name: 'Dilute Hydrochloric Acid', role: 'liquid', color: 'rgba(186, 230, 253, 0.42)' }
    ],
    products: [
      { formula: 'CaCl₂', state: '(aq)', name: 'Calcium Chloride', role: 'liquid', color: 'rgba(224, 242, 254, 0.45)' },
      { formula: 'CO₂', state: '(g)', name: 'Carbon Dioxide', role: 'gas', color: '#cbd5e1' }
    ],
    apparatus: ['conical_flask', 'beaker', 'gas_collector', 'stand'],
    effects: {
      gas: { formula: 'CO₂(g)', name: 'Carbon Dioxide gas', color: '#cbd5e1' },
      colourChange: null,
      precipitate: null,
      heating: { required: false, thermalType: 'exothermic', initialTemp: 25, peakTemp: 29 },
      dissolution: { solidName: 'CaCO₃(s)', solidColor: '#e2e8f0' }
    },
    stages: [
      { title: 'Initial Apparatus', summary: 'Marble chips (CaCO₃) are placed in a conical flask connected to a gas collector.' },
      { title: 'Reactants Introduced', summary: 'Dilute hydrochloric acid is poured onto the calcium carbonate.' },
      { title: 'Reaction Begins', summary: 'H⁺ ions react with carbonate ions (CO₃²⁻) at the solid surface.' },
      { title: 'Observable Changes', summary: 'Brisk effervescence of CO₂(g) bubbles rises and collects in the delivery jar.' },
      { title: 'Products Form', summary: 'Marble chips dissolve into clear aqueous calcium chloride (CaCl₂).' },
      { title: 'Final Observations', summary: 'Clear CaCl₂(aq) solution remains with CO₂(g) collected.' }
    ],
    molecular: {
      reactantAtoms: [
        { label: 'Ca²⁺', color: '#94a3b8', r: 15, count: 2 },
        { label: 'CO₃²⁻', color: '#f8fafc', r: 15, count: 2 },
        { label: 'H⁺', color: '#ef4444', r: 9, count: 4 }
      ],
      productAtoms: [
        { label: 'Ca²⁺', color: '#94a3b8', r: 15, count: 2 },
        { label: 'H₂O', color: '#38bdf8', r: 12, count: 2, bonded: true },
        { label: 'CO₂', color: '#cbd5e1', r: 14, count: 2, bonded: true }
      ],
      explanation: 'CO₃²⁻ + 2H⁺ → H₂O(l) + CO₂(g), dissolving the solid ionic lattice.'
    },
    safetyNote: 'Virtual simulation only. Always use eye protection when handling dilute acids in a real lab.'
  }
};

export function isHazardousQuery(text) {
  const lower = String(text || '').toLowerCase();
  return HAZARDOUS_KEYWORDS.some(k => lower.includes(k));
}

export function matchChemLabReactionId(text) {
  const lower = String(text || '').toLowerCase();
  if (!lower || isHazardousQuery(lower)) return null;

  if (/\b(zinc|zn)\b/.test(lower) && /\b(hydrochloric|hcl)\b/.test(lower)) return 'zn_hcl';
  if (/\b(silver\s+nitrate|agno3)\b/.test(lower) && /\b(sodium\s+chloride|nacl)\b/.test(lower)) return 'agno3_nacl';
  if (/\b(iron|fe)\b/.test(lower) && /\b(copper(\s*\(ii\))?\s+sul[fp]ate|cuso4)\b/.test(lower)) return 'fe_cuso4';
  if (/\b(hydrochloric|hcl)\b/.test(lower) && /\b(sodium\s+hydroxide|naoh)\b/.test(lower)) return 'hcl_naoh';
  if (/\b(neutrali[sz]ation)\b/.test(lower)) return 'hcl_naoh';
  if (/\b(calcium\s+carbonate|caco3|limestone|marble)\b/.test(lower) && /\b(hydrochloric|hcl|acid)\b/.test(lower)) return 'caco3_hcl';
  if (/\b(calcium\s+carbonate|caco3)\b/.test(lower) && /\b(decompos|heat|thermal)\b/.test(lower)) return 'caco3_heat';
  if (/\b(baking\s+soda|sodium\s+bicarbonate|nahco3)\b/.test(lower) && /\b(vinegar|acetic|ch3cooh)\b/.test(lower)) return 'nahco3_ch3cooh';
  if (/\b(potassium\s+iodide|ki)\b/.test(lower) && /\b(lead(\s*\(ii\))?\s+nitrate|pb\(no3\)2)\b/.test(lower)) return 'ki_pbno3';
  if (/\b(cuso4|copper(\s*\(ii\))?\s+sul[fp]ate)\b/.test(lower) && /\b(dehydrat|hydrat|crystall|heat)\b/.test(lower)) return 'cuso4_hydration';
  return null;
}

/**
 * Resolves and validates a `chem-lab` spec against the reviewed registry.
 * Hazardous or unreviewed reactions are downgraded to a safe conceptual card.
 */
export function resolveChemLabSpec(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, reason: 'Invalid chem-lab specification' };
  }

  const combinedText = `${parsed.reactionId || ''} ${parsed.title || ''} ${parsed.equation || ''}`;
  if (parsed.hazardous === true || isHazardousQuery(combinedText)) {
    return {
      valid: true,
      spec: {
        mode: 'safe_conceptual',
        title: String(parsed.title || 'Chemical Safety & Conceptual Overview').slice(0, 140),
        equation: String(parsed.equation || '').slice(0, 160),
        explanation: String(parsed.explanation || 'This reaction involves hazardous substances or conditions and is presented conceptually rather than as an interactive laboratory simulation.').slice(0, 800),
        safetyNote: 'Safety Notice: NeoMind restricts interactive simulations to reviewed educational demonstrations and does not provide operational procedures, quantities, or conditions for hazardous reactions.'
      }
    };
  }

  const directId = typeof parsed.reactionId === 'string' ? parsed.reactionId.trim().toLowerCase() : '';
  const resolvedId = CHEM_LAB_REACTIONS[directId]
    ? directId
    : matchChemLabReactionId(combinedText);

  if (resolvedId && CHEM_LAB_REACTIONS[resolvedId]) {
    return {
      valid: true,
      spec: {
        mode: 'interactive_lab',
        reaction: CHEM_LAB_REACTIONS[resolvedId]
      }
    };
  }

  // Fallback safe conceptual view for unreviewed reactions
  if (parsed.title || parsed.equation) {
    return {
      valid: true,
      spec: {
        mode: 'safe_conceptual',
        title: String(parsed.title || 'Conceptual Reaction Overview').slice(0, 140),
        equation: String(parsed.equation || '').slice(0, 160),
        explanation: String(parsed.explanation || 'Conceptual overview of the requested reaction. Interactive virtual lab simulations are limited to reviewed educational experiments.').slice(0, 800),
        safetyNote: 'Virtual Educational Model: Only reviewed educational demonstrations are simulated interactively.'
      }
    };
  }

  return { valid: false, reason: 'No reactionId or conceptual title provided' };
}


/**
 * Shared Experiment-State Controller
 * Synchronizes Lab View, Molecular View, Equation View, and Timeline
 * without restarting the experiment when switching tabs.
 */
export function getReactionPhaseMetadata(reaction, stageIndex) {
  const idx = Math.max(0, Math.min((reaction?.stages?.length || 6) - 1, Number(stageIndex) || 0));
  const phases = ['setup', 'reactants', 'reacting', 'observing', 'products', 'complete'];
  const progressByStage = [0, 0.2, 0.45, 0.7, 0.9, 1];
  const equationHighlightByStage = ['none', 'reactants', 'arrow', 'arrow', 'products', 'all'];
  const molecularModeByStage = ['reactants', 'reactants', 'transition', 'transition', 'products', 'products'];

  return {
    stageIndex: idx,
    phase: phases[idx] || 'setup',
    progress: progressByStage[idx] ?? 0,
    percent: Math.round((progressByStage[idx] ?? 0) * 100),
    equationHighlight: equationHighlightByStage[idx] || 'none',
    molecularMode: molecularModeByStage[idx] || 'reactants',
    conceptualConditions: reaction?.effects?.heating?.required
      ? 'Conceptual condition: sustained thermal energy applied (virtual model)'
      : 'Conceptual condition: aqueous/contact reaction at ambient virtual conditions'
  };
}

export function createChemLabController(reaction) {
  const totalStages = Array.isArray(reaction?.stages) ? reaction.stages.length : 6;
  const listeners = new Set();

  const state = {
    stageIndex: 0,
    activeView: 'lab', // 'lab' | 'molecular' | 'equation'
    isPlaying: false,
    poured: false,
    pouringAnim: 0,
    heaterOn: false,
    labZoom: 1,
    labAngled: false,
    molecularZoom: 1,
    molecularRotation: 0,
    selectedSpecies: null,
    ...getReactionPhaseMetadata(reaction, 0)
  };

  const notify = () => {
    const snapshot = { ...state };
    for (const fn of listeners) fn(snapshot);
  };

  return {
    getState: () => ({ ...state }),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setView(view) {
      if (view === 'lab' || view === 'molecular' || view === 'equation') {
        state.activeView = view;
        notify();
      }
    },
    setStage(idx) {
      const clamped = Math.max(0, Math.min(totalStages - 1, idx));
      state.stageIndex = clamped;
      if (clamped >= 1) state.poured = true;
      if (clamped === 0) {
        state.poured = false;
        state.pouringAnim = 0;
        state.heaterOn = false;
      }
      if (reaction?.effects?.heating?.required && clamped >= 1) {
        state.heaterOn = true;
      }
      Object.assign(state, getReactionPhaseMetadata(reaction, clamped));
      notify();
    },
    nextStage() {
      if (state.stageIndex < totalStages - 1) {
        this.setStage(state.stageIndex + 1);
      }
    },
    prevStage() {
      if (state.stageIndex > 0) {
        this.setStage(state.stageIndex - 1);
      }
    },
    triggerPour() {
      state.poured = true;
      state.pouringAnim = 1;
      if (state.stageIndex < 1) {
        this.setStage(1);
      } else {
        notify();
      }
    },
    toggleHeater() {
      state.heaterOn = !state.heaterOn;
      if (state.heaterOn && state.stageIndex < 2) {
        this.setStage(2);
      } else {
        notify();
      }
    },
    setPlaying(playing) {
      state.isPlaying = Boolean(playing);
      notify();
    },
    restart() {
      state.isPlaying = false;
      state.selectedSpecies = null;
      this.setStage(0);
    },
    adjustLabZoom(delta) {
      state.labZoom = Math.max(0.85, Math.min(1.5, Number((state.labZoom + delta).toFixed(2))));
      notify();
    },
    toggleLabAngle() {
      state.labAngled = !state.labAngled;
      notify();
    },
    adjustMolecularZoom(delta) {
      state.molecularZoom = Math.max(0.75, Math.min(1.6, Number((state.molecularZoom + delta).toFixed(2))));
      notify();
    },
    rotateMolecular(degDelta) {
      state.molecularRotation = (state.molecularRotation + degDelta) % 360;
      notify();
    },
    selectSpecies(species) {
      state.selectedSpecies = species || null;
      notify();
    },
    stepAnimation(dtStep = 0.06) {
      if (state.pouringAnim > 0) {
        state.pouringAnim = Math.max(0, state.pouringAnim - dtStep);
        return true;
      }
      return false;
    }
  };
}
