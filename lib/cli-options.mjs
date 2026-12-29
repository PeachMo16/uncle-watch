import { validDate } from './history.mjs';

export function parseArgs(argv) {
  const supplied = new Set();
  const positional = [], options = { history: false, cap: undefined, recentDays: 90, asOf: undefined, json: false, dataDir: 'data', help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      if (supplied.has(arg)) throw new Error('duplicate option ' + arg);
      supplied.add(arg);
    }
    if (arg === '--history') options.history = true;
    else if (arg === '--offline') options.offline = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (['--limit', '--recent-days', '--as-of', '--data-dir'].includes(arg)) {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--limit') options.cap = value === 'all' ? Infinity : Number(value);
      if (arg === '--recent-days') options.recentDays = Number(value);
      if (arg === '--as-of') options.asOf = value;
      if (arg === '--data-dir') options.dataDir = value;
    } else if (arg === '--offsets') {
      const values = argv[++i]?.split(',').map(s => s.trim());
      if (!values?.every(s => /^[+-]?\d+$/.test(s)))
        throw new Error('--offsets requires comma-separated whole days, e.g. -14,0,14');
      options.offsets = values.map(Number);
    } else if (arg.startsWith('-')) throw new Error(`unknown option ${arg}`);
    else positional.push(arg);
  }
  if (positional.length > 2) throw new Error('quote a multi-word insider name as one argument');
  if (options.cap !== undefined && options.cap !== Infinity && (!Number.isSafeInteger(options.cap) || options.cap < 1)) throw new Error('--limit must be a positive integer or all');
  if (!Number.isSafeInteger(options.recentDays) || options.recentDays < 1 || options.recentDays > 36500) throw new Error('--recent-days must be an integer from 1 to 36500');
  if (options.asOf && !validDate(options.asOf)) throw new Error('--as-of must be a real YYYY-MM-DD date');
  const [command, argument] = positional;
  const shared = ['--limit', '--data-dir'];
  const allowed = {
    case: ['--json'], reconcile: ['--json'], parallel: ['--offsets', '--json'],
    who: [...shared, '--as-of', '--recent-days', '--json', '--history'],
    rate: [...shared, '--history'], actions: [...shared, '--history'],
    trace: [...shared, '--history', '--as-of', '--json', '--offline'],
    story: [...shared, '--history', '--as-of', '--json'], tickets: ['--data-dir'],
  };
  if (Object.hasOwn(allowed, command)) {
    if (command === 'tickets' && argument) throw new Error('tickets takes no argument');
    for (const flag of supplied) {
      if (flag !== '--help' && !allowed[command].includes(flag)) throw new Error(flag + ' is not supported by ' + command);
    }
    if (['story', 'trace', 'actions', 'rate'].includes(command) && argument && !/^[a-z0-9][a-z0-9.-]{0,14}$/i.test(argument))
      throw new Error('invalid ticker');
  }
  return { command, argument, options };
}
