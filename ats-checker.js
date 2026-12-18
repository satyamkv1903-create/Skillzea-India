const cvReview = (() => {
  const MAX_PDF_BYTES = 5 * 1024 * 1024;
  const MAX_PAGES = 10;
  const MAX_TEXT_CHARS = 200000;
  const MAX_TEXT_ITEMS = 50000;
  const STOP = new Set(('and the for from are can could have has had with not but was you who all also any many may such than too should about ability able across apply business candidate company day demonstrate duties employer excellent experience first following good including knowledge looking management must needs offer person position preferred provide qualifications related required requirements responsibility responsibilities role seeking skills strong successful support team their these they this through understanding using were what when where which will with work working would years your').split(' '));
  const PHRASES = 'data analysis|project management|market research|financial modelling|data visualisation|customer service|content writing|social media|digital marketing|google analytics|google sheets|power bi|machine learning|graphic design|user research|business development|search engine optimization|microsoft excel'.split('|');
  const ACTION = /\b(led|built|managed|created|designed|developed|organized|organised|launched|improved|increased|reduced|analyzed|analysed|coordinated|conducted|delivered|implemented|wrote|trained|presented|researched|automated|optimized|optimised|generated|planned)\b/gi;
  const normalize = text => text.toLowerCase().replace(/\s+/g, ' ').trim();
  const contains = (text, term) => new RegExp('(^|[^a-z0-9+#])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9+#])').test(text);

  function keywords(description) {
    let text = normalize(description);
    const phrases = PHRASES.filter(phrase => contains(text, phrase));
    for (const phrase of phrases) text = text.replaceAll(phrase, ' ');
    const counts = new Map();
    for (const word of text.match(/[a-z][a-z0-9+#]*/g) || []) {
      if ((word.length >= 3 || ['go', 'r', 'ui', 'ux', 'ai'].includes(word)) && !STOP.has(word))
        counts.set(word, (counts.get(word) || 0) + 1);
    }
    return [...phrases, ...[...counts].sort((a, b) => b[1] - a[1]).map(([word]) => word)].slice(0, 16);
  }

  function analyze(source, description = '') {
    if (source.length > MAX_TEXT_CHARS || description.length > 16000) throw new Error('The CV or job description is too long. Use a shorter document.');
    const lines = source.replaceAll('\u00a0', ' ').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const text = normalize(lines.join(' '));
    const words = text.match(/[\p{L}\p{N}]+/gu)?.length || 0;
    if (words < 25 || text.length < 100)
      throw new Error('Add at least 25 words of readable CV text. For a scanned PDF, paste the text below.');
    const email = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.test(text);
    const phone = /(?:^|[\s:(])(?:\+?\d{1,3}[ .()-])?(?:\d[ .()-]?){9,12}\d(?=$|[\s.)])/.test(text);
    const heading = expression => lines.some(line => expression.test(line));
    const sections = [
      ['Education', heading(/^(education|academic background|qualifications?)(?:\s*[:–-].*)?$/i), 10],
      ['Skills', heading(/^(skills|technical skills|core skills|core competencies)(?:\s*[:–-].*)?$/i), 10],
      ['Experience or Projects', heading(/^(?:(?:work|professional|relevant|volunteer|internship)\s+)?experience(?:\s*[:–-].*)?$|^(?:selected |academic )?projects?(?:\s*[:–-].*)?$|^(employment|internships?|work history)(?:\s*[:–-].*)?$/i), 10]
    ];
    const action = source.match(ACTION)?.length || 0;
    const results = source.match(/\b\d+(?:[.,]\d+)?(?:\s?%|\s+(?:users|clients|customers|students|hours?|days?|projects|sales|views|leads)\b)/gi)?.length || 0;
    const evidence = Math.min(action, 5) * 3 + Math.min(results, 3) * 5;
    const lengthPoints = words >= 130 && words <= 1000 ? 10 : words >= 75 && words <= 1400 ? 7 : 3;
    const structurePoints = (lines.length >= 8 ? 6 : 1) + (lines.filter(line => line.length >= 220).length < 3 ? 4 : 1);
    const base = [
      ['Contact details', (email ? 12 : 0) + (phone ? 8 : 0), 20],
      ['Section headings', sections.filter(([, found]) => found).reduce((sum, item) => sum + item[2], 0), 30],
      ['Evidence and impact', evidence, 30],
      ['Text readability', lengthPoints + structurePoints, 20]
    ];
    const terms = keywords(description);
    const matched = terms.filter(term => contains(text, term));
    const missing = terms.filter(term => !matched.includes(term));
    const breakdown = terms.length ? [
      ...base.map(([label, points, max]) => [label, Math.round(points * .7), Math.round(max * .7)]),
      ['Job keyword coverage', Math.round(30 * matched.length / terms.length), 30]
    ] : base;
    const tips = [
      !email && 'Add a professional email address.',
      !phone && 'Add a reachable phone number.',
      ...sections.filter(([, found]) => !found).map(([label]) => 'Add a standalone ' + label + ' heading.'),
      action < 3 && 'Start key bullets with a specific action, such as “built” or “analysed.”',
      results < 2 && 'Quantify genuine results with figures such as hours saved, people reached, or conversion rates.',
      words < 130 && 'Add relevant examples and responsibilities so the reader can understand your work.',
      words > 1000 && 'Trim older or unrelated content so your most relevant work is easy to find.',
      missing.length > 0 && 'Use missing job terms only where you can support them with real experience.'
    ].filter(Boolean);
    return { version: 2, score: breakdown.reduce((sum, [, points]) => sum + points, 0), breakdown, words, matched, missing, tips };
  }

  let reader;
  function loadPdfReader() {
    if (globalThis.pdfjsLib) return Promise.resolve(globalThis.pdfjsLib);
    reader ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => globalThis.pdfjsLib ? resolve(globalThis.pdfjsLib) : reject(new Error('The PDF reader did not load.'));
      script.onerror = () => { script.remove(); reject(new Error('The PDF reader could not load. Paste your CV text instead.')); };
      document.head.append(script);
    }).catch(error => { reader = null; throw error; });
    return reader;
  }

  async function extract(file) {
    if (!file?.size || file.size > MAX_PDF_BYTES) throw new Error('Choose a PDF file up to 5 MB.');
    const pdfjsLib = await loadPdfReader();
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const task = pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, disableFontFace: true });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > MAX_PAGES) throw new Error('Use a PDF of 10 pages or fewer, or paste the relevant pages as text.');
      const pages = [];
      let totalChars=0,totalItems=0;
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        const lines = [];
        let line = '';
        let height;
        for (const item of content.items) {
          if (typeof item.str !== 'string') continue;
          totalChars+=item.str.length;totalItems++;
          if(totalChars>MAX_TEXT_CHARS||totalItems>MAX_TEXT_ITEMS)throw new Error('This PDF is too complex. Use a shorter PDF or paste the relevant text.');
          const nextHeight = item.transform?.[5];
          if (height !== undefined && Math.abs(height - nextHeight) > 3 && line) {
            lines.push(line);
            line = '';
          }
          line += (line ? ' ' : '') + item.str;
          height = nextHeight;
          if (item.hasEOL && line) { lines.push(line); line = ''; }
        }
        pages.push([...lines, line].join('\n'));
        page.cleanup();
      }
      return pages.join('\n');
    } finally { await task.destroy(); }
  }

  function saved(value) {
    try {
      const review = JSON.parse(value);
      return review?.version === 2 && Array.isArray(review.breakdown) && Array.isArray(review.tips)
        && Array.isArray(review.matched) && Array.isArray(review.missing) ? review : null;
    } catch { return null; }
  }

  return { analyze, extract, saved };
})();

