import { useState } from 'react';
import { isQuestion, labelQuestion } from '../claude/question';
import { AskClaude } from './AskClaude';
import { PasteBox } from './PasteBox';

const question = labelQuestion();

// Claude reads a photo of the bag, for a label the phone gets wrong or can't read.
export function AskAboutBag({ onAnswer }: { onAnswer: (answer: string) => void }) {
  const [answer, setAnswer] = useState('');
  return (
    <AskClaude question={question} there="Add your photo there and send it. When the whole answer is in, copy it and come back.">
      <PasteBox
        label="Claude's answer" value={answer} onChange={setAnswer} hint="It takes the place of what the phone read. What you typed yourself stays."
        refuse={(pasted) => (isQuestion(pasted, question) ? "This is still the question. Copy Claude's answer first." : null)}
      />
      <button type="button" className="button primary" disabled={!answer.trim()} onClick={() => onAnswer(answer)}>Fill in the form</button>
    </AskClaude>
  );
}
