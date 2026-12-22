// The app ships only a list of questions. Tests of marking, support and
// progress need the real ones, so they get the source the database is seeded
// from.
import { setBank } from '../examprep/bank';
import { setCsItems } from '../examprep/j277';
import { source, sourceCsItems } from '../../scripts/content/source';

setBank(source, sourceCsItems);
setCsItems(sourceCsItems);
