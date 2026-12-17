/* Shared subject catalog for KAISER student and admin interfaces. */
(function () {
  'use strict';
  const standard = [
    {name:'Matematika', glyph:'∑', accent:'blue', aliases:['math','mathematics','matematika milliy sertifikat','математика']},
    {name:'Fizika', glyph:'⚛', accent:'violet', aliases:['physics','физика']},
    {name:'Tarix', glyph:'⌛', accent:'gold', aliases:['history','tarix fani','история','o‘zbekiston tarixi','jahon tarixi']},
    {name:'Kimyo', glyph:'⚗', accent:'mint', aliases:['chemistry','химия']},
    {name:'Ona tili va adabiyot', glyph:'Aa', accent:'rose', aliases:['ona tili','ona tili va adabiyoti','o‘zbek tili','uzbek language','o‘zbek tili va adabiyoti']},
    {name:'Biologiya', glyph:'🧬', accent:'teal', aliases:['biology','биология']},
    {name:'Ingliz tili', glyph:'EN', accent:'sky', aliases:['english','english language','ingliz','ingliz tili milliy sertifikat']},
    {name:'IELTS', glyph:'IELTS', accent:'rose', aliases:[]},
    {name:'SAT', glyph:'SAT', accent:'indigo', aliases:['sat math','sat matematika','sat mathematics','sat math mock']},
  ];
  const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[‘’ʻʼ`´]/g,"'").replace(/\s+/g,' ');
  const lookup = new Map();
  for (const item of standard) for (const value of [item.name,...item.aliases]) lookup.set(normalize(value),item);
  function canonical(value) {
    const raw = String(value ?? '').trim().replace(/\s+/g,' ');
    return lookup.get(normalize(raw))?.name || raw || 'Boshqa fan';
  }
  function key(value) { return normalize(canonical(value)); }
  function list(tests = []) {
    const cards = new Map(standard.map(item => [key(item.name), {...item,key:key(item.name),count:0}]));
    for (const test of tests) {
      const id = key(test.subject);
      if (!cards.has(id)) cards.set(id,{name:canonical(test.subject),key:id,glyph:'▤',accent:'slate',count:0});
      cards.get(id).count++;
    }
    return [...cards.values()];
  }
  window.KaiserSubjects = Object.freeze({canonical,key,list});
})();

