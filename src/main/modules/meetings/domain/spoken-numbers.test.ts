import { expect, it } from 'vitest';
import { joinWords, type Word } from './span';
import { writeNumbersAsDigits } from './spoken-numbers';

const words = (text: string): Word[] => text.split(' ').map((word, i) => ({ text: ` ${word}`, startMs: i * 100, endMs: i * 100 + 80 }));
const written = (text: string) => joinWords(writeNumbersAsDigits(words(text)));

it.each([
  ['Em dois mil e vinte e cinco, começamos.', 'Em 2025, começamos.'],
  ['em mil novecentos e noventa e oito', 'em 1998'],
  ['a Lei doze mil seiscentos e cinquenta e um.', 'a Lei 12.651.'],
  ['custa dois mil e vinte e cinco reais', 'custa 2.025 reais'],
  ['cento e sessenta e um mil famílias', '161 mil famílias'],
  ['são trinta milhões', 'são 30 milhões'],
  ['dois milhões e trezentos mil', 'dois milhões e 300 mil'],
  ['Cinquenta por cento, no total', '50%, no total'],
  ['três por cento e cem por cento', '3% e 100%'],
  ['vinte e três vírgula cinco por cento', '23,5%'],
  ['um vírgula zero cinco', '1,05'],
  ['quinhentas e duas pessoas', '502 pessoas'],
  ['de quinze a vinte dias', 'de 15 a 20 dias'],
  ['vinte e seis ou vinte e cinco', '26 ou 25'],
  ['Trinta, quarenta e catorze', '30, 40 e 14'],
  ['em dois mil e vinte e três quinhentos e sessenta e uma', 'em 2023 561'],
])('%s → %s', (spoken, expected) => {
  expect(written(spoken)).toBe(expected);
});

it.each([
  'um projeto com três etapas e dez pessoas',
  'número três meia dois cinco',
  'às oito e trinta',
  'de quatro a doze anos',
  'mil pessoas',
  'uns dois mil',
  'vinte cinco',
  'por cento',
  'O prazo é 2025.',
])('deixa como foi dito: %s', (spoken) => {
  expect(written(spoken)).toBe(spoken);
});

it('o número ocupa o tempo de todas as palavras dele', () => {
  expect(writeNumbersAsDigits(words('foram vinte e cinco casos'))).toEqual([
    { text: ' foram', startMs: 0, endMs: 80 },
    { text: ' 25', startMs: 100, endMs: 380 },
    { text: ' casos', startMs: 400, endMs: 480 },
  ]);
});
