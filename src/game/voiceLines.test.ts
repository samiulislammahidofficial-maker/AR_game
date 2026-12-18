import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canTriggerVoiceLine,
  pickVoiceLine,
  selectBanglaFemaleVoice,
  VOICE_COOLDOWN_MS,
  VOICE_LINE_BANK,
} from './voiceLines';

test('selectBanglaFemaleVoice prefers bn-BD Nabanita over male Bengali voices', () => {
  const voices = [
    { name: 'Microsoft Pradeep Online (Natural) - Bengali (Bangladesh)', lang: 'bn-BD' },
    { name: 'Microsoft Bashkar Online (Natural) - Bengali (India)', lang: 'bn-IN' },
    { name: 'Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)', lang: 'bn-BD' },
    { name: 'Microsoft Tanishaa Online (Natural) - Bengali (India)', lang: 'bn-IN' },
  ];
  const chosen = selectBanglaFemaleVoice(voices);
  assert.equal(chosen?.name, 'Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)');
});

test('selectBanglaFemaleVoice falls back to bn-IN Tanishaa or Google বাংলা when bn-BD female is missing', () => {
  const voices = [
    { name: 'Microsoft Pradeep', lang: 'bn-BD' },
    { name: 'Google বাংলা', lang: 'bn-IN' },
    { name: 'Microsoft David', lang: 'en-US' },
  ];
  const chosen = selectBanglaFemaleVoice(voices);
  assert.equal(chosen?.name, 'Google বাংলা');
});

test('selectBanglaFemaleVoice never picks a male voice when a female voice exists', () => {
  const voices = [
    { name: 'Microsoft Pradeep', lang: 'bn-BD' },
    { name: 'Samantha Female', lang: 'en-US' },
  ];
  const chosen = selectBanglaFemaleVoice(voices);
  assert.equal(chosen?.name, 'Samantha Female');
});

test('pickVoiceLine prioritizes "আরো জোরে মার শালারে!" on consecutive or heavy hits', () => {
  const streakLine = pickVoiceLine('hit', { consecutiveHits: 2, damage: 20 });
  assert.equal(streakLine.text, 'আরো জোরে মার শালারে!');
  assert.equal(streakLine.audioUrl, '/audio/aro-jore-maar.mp3');

  const heavyLine = pickVoiceLine('hit', { consecutiveHits: 1, damage: 55 });
  assert.equal(heavyLine.text, 'আরো জোরে মার শালারে!');
});

test('pickVoiceLine returns expected Bangla lines and mp3 paths for all combat triggers', () => {
  assert.equal(pickVoiceLine('medkit').text, 'একটু ব্যান্ডেজ লাগাই, আসতেছি!');
  assert.equal(pickVoiceLine('medkit').audioUrl, '/audio/bandage-lagai.mp3');

  assert.equal(pickVoiceLine('smoke').text, 'ধোঁয়া দিলাম, এখন খুঁজে বের কর!');
  assert.equal(pickVoiceLine('smoke').audioUrl, '/audio/dhoa-dilam.mp3');

  assert.equal(pickVoiceLine('zone_low_hp').text, 'পালা পালা, জোন আসতেছে!');
  assert.equal(pickVoiceLine('zone_low_hp').audioUrl, '/audio/zone-astese.mp3');

  assert.equal(pickVoiceLine('victory').text, 'জিতে গেছি! বিরিয়ানি খাওয়া!');
  assert.equal(pickVoiceLine('victory').audioUrl, '/audio/biryani-khawa.mp3');

  assert.equal(VOICE_LINE_BANK.hit.length, 3);
  assert.equal(VOICE_LINE_BANK.elimination.length, 3);
  assert.equal(VOICE_LINE_BANK.reload.length, 2);
});

test('canTriggerVoiceLine enforces 2.5-second cooldown unless bypassed', () => {
  assert.equal(VOICE_COOLDOWN_MS, 2500);
  assert.equal(canTriggerVoiceLine(10000, 0), true);
  assert.equal(canTriggerVoiceLine(11200, 10000), false);
  assert.equal(canTriggerVoiceLine(12499, 10000), false);
  assert.equal(canTriggerVoiceLine(12500, 10000), true);
  assert.equal(canTriggerVoiceLine(10500, 10000, VOICE_COOLDOWN_MS, true), true);
});
