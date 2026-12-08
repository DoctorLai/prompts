/**
 * Collects build errors and warnings, then prints them. Inside GitHub Actions they are also
 * emitted as workflow commands so they show up as annotations on the commit / pull request.
 */
export class Diagnostics {
  constructor() {
    /** @type {{level: 'error' | 'warning', message: string, file?: string}[]} */
    this.items = [];
  }

  error(message, file) {
    this.items.push({ level: 'error', message, file });
  }

  warn(message, file) {
    this.items.push({ level: 'warning', message, file });
  }

  get errors() {
    return this.items.filter((d) => d.level === 'error');
  }

  get warnings() {
    return this.items.filter((d) => d.level === 'warning');
  }

  /**
   * Print all diagnostics.
   * @param {{github?: boolean, log?: (line: string) => void}} [options]
   */
  report({ github = Boolean(process.env.GITHUB_ACTIONS), log = console.error } = {}) {
    for (const { level, message, file } of this.items) {
      if (github) {
        const location = file ? ` file=${escapeProperty(file)}` : '';
        log(`::${level}${location}::${escapeData(message)}`);
      } else {
        log(`${level === 'error' ? 'error' : 'warn '}  ${file ? `${file}: ` : ''}${message}`);
      }
    }
  }
}

function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}
