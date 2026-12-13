import { useMessages } from '../../app/preferences';
import { DocText, useDoc } from '../docs/Docs';
import { DeveloperPage } from './DeveloperPage';

function Versions() {
  return <DocText doc={useDoc('changelogs')} label={useMessages().docs.names.changelogs} />;
}

/** Alle versies van Symbios, uit dezelfde bestanden als /documentatie/changelogs. */
export default function Changelogs() {
  const d = useMessages().docs;
  return <DeveloperPage title={d.names.changelogs} lead={d.changelogsLead}><Versions /></DeveloperPage>;
}
