// Takes away what a chat or a web page puts around plain text: links, bold and code.
// A place that was left open in a form ("Roaster: <as printed>") says nothing.
export const unmarked = (text: string): string =>
  text
    .replace(/\[([^\]\n]*)\]\((https?:[^)\s]+)\)/g, '$1 $2')
    .replace(/<\/?(?!https?:)[a-z][^<>\n]*>/gi, ' ')
    .replace(/\*\*|__|`+/g, '');
