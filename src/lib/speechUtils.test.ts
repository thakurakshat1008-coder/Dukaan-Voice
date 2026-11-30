import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRecordingDuration,
  getSpeechLocale,
  normalizeIndianSpeechTranscript,
  sanitizeAudioMimeType,
} from './speechUtils';

test('normalizeIndianSpeechTranscript converts spoken Hindi amounts and Devanagari digits', () => {
  assert.equal(
    normalizeIndianSpeechTranscript('Aaj pandra sau rupaye ki sales hui'),
    'Aaj 1500 rupaye ki sales hui',
  );
  assert.equal(
    normalizeIndianSpeechTranscript('Rahul ko teen sau rupaye udhar diya'),
    'Rahul ko 300 rupaye udhaar diya',
  );
  assert.equal(
    normalizeIndianSpeechTranscript('आज १५०० रुपये की बिक्री हुई', 'hindi'),
    'आज 1500 रुपये की बिक्री हुई',
  );
  assert.equal(
    normalizeIndianSpeechTranscript('Rs. 1,250 received via phone pe'),
    '₹1250 received via PhonePe',
  );
  assert.equal(
    normalizeIndianSpeechTranscript('  do hazaar   rupaye   cash sale  '),
    '2000 rupaye cash sale',
  );
});

test('formatRecordingDuration formats seconds as MM:SS safely', () => {
  assert.equal(formatRecordingDuration(0), '00:00');
  assert.equal(formatRecordingDuration(7), '00:07');
  assert.equal(formatRecordingDuration(65), '01:05');
  assert.equal(formatRecordingDuration(-4), '00:00');
});

test('getSpeechLocale and sanitizeAudioMimeType validate locales and MIME types', () => {
  assert.equal(getSpeechLocale('english'), 'en-IN');
  assert.equal(getSpeechLocale('hindi'), 'hi-IN');
  assert.equal(getSpeechLocale('hinglish'), 'hi-IN');

  assert.equal(sanitizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(sanitizeAudioMimeType('audio/mp4'), 'audio/mp4');
  assert.equal(sanitizeAudioMimeType('text/html'), null);
  assert.equal(sanitizeAudioMimeType('application/javascript'), null);
});
