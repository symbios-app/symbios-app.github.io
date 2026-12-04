import { en } from './en';
import { nl, type Messages } from './nl';

export type Lang = 'nl' | 'en';
export type { Messages };
export const MESSAGES: Record<Lang, Messages> = { nl, en };

export { lowerFirst, upperFirst } from './case';
