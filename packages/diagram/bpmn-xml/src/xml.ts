/** An element of a parsed XML document. */
export interface DiagramXmlElement {
  /** Namespace URI, `''` without one. */
  readonly ns: string;
  /** Local name. */
  readonly name: string;
  /** Attributes by local name; namespace declarations are left out. */
  readonly attributes: Readonly<Record<string, string>>;
  /** Child elements in order. */
  readonly children: readonly DiagramXmlElement[];
  /** Text content directly inside the element. */
  readonly text: string;
}

/** Ceilings of the XML parser. */
export interface DiagramXmlLimits {
  /** Most characters, 8,000,000. */
  readonly bytes?: number;
  /** Deepest nesting, 64. */
  readonly depth?: number;
  /** Most elements, 50,000. */
  readonly elements?: number;
  /** Most attributes of one element, 64. */
  readonly attributes?: number;
}

const LIMITS: Required<DiagramXmlLimits> = { bytes: 8_000_000, depth: 64, elements: 50_000, attributes: 64 };
const NAME = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/;
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/** An XML document that could not be read safely. */
export class DiagramXmlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiagramXmlError';
  }
}

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);?/g, (match, entity: string) => {
    if (!match.endsWith(';')) {
      throw new DiagramXmlError('An entity reference is not closed.');
    }
    if (entity.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    }
    const value = ENTITIES[entity];
    if (value === undefined) {
      throw new DiagramXmlError(`The entity ${entity} is not allowed.`);
    }
    return value;
  });
}

interface Frame {
  readonly qname: string;
  readonly prefixes: Map<string, string>;
  readonly raw: Record<string, string>;
  readonly children: DiagramXmlElement[];
  text: string;
}

/**
 * A small, strict XML reader for untrusted documents: no DTD, no external or custom entities, no processing beyond the
 * XML declaration, namespaces resolved, sizes capped. Throws `DiagramXmlError`.
 */
export function parseDiagramXml(source: string, limits: DiagramXmlLimits = {}): DiagramXmlElement {
  const caps = { ...LIMITS, ...limits };
  if (source.length > caps.bytes) {
    throw new DiagramXmlError(`The document is larger than ${caps.bytes.toLocaleString('en-US')} characters.`);
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw new DiagramXmlError('Document types and entity declarations are not allowed.');
  }
  const stack: Frame[] = [];
  let root: DiagramXmlElement | null = null;
  let count = 0;
  let index = 0;
  const resolve = (frame: Frame, qname: string, attribute: boolean): { ns: string; name: string } => {
    const colon = qname.indexOf(':');
    const prefix = colon >= 0 ? qname.slice(0, colon) : '';
    const name = colon >= 0 ? qname.slice(colon + 1) : qname;
    if (attribute && !prefix) {
      return { ns: '', name };
    }
    const ns = frame.prefixes.get(prefix);
    if (ns === undefined) {
      if (prefix === 'xml') {
        return { ns: 'http://www.w3.org/XML/1998/namespace', name };
      }
      throw new DiagramXmlError(`The prefix ${prefix} is not declared.`);
    }
    return { ns, name };
  };
  const close = (frame: Frame): DiagramXmlElement => {
    const { ns, name } = resolve(frame, frame.qname, false);
    const attributes: Record<string, string> = {};
    for (const [key, value] of Object.entries(frame.raw)) {
      if (key === 'xmlns' || key.startsWith('xmlns:')) {
        continue;
      }
      attributes[resolve(frame, key, true).name] = value;
    }
    return { ns, name, attributes, children: frame.children, text: frame.text.trim() };
  };
  while (index < source.length) {
    const open = source.indexOf('<', index);
    const text = source.slice(index, open < 0 ? source.length : open);
    if (text.trim()) {
      const parent = stack[stack.length - 1];
      if (!parent) {
        throw new DiagramXmlError('There is text outside the root element.');
      }
      parent.text += decode(text);
    }
    if (open < 0) {
      break;
    }
    if (source.startsWith('<?', open)) {
      const end = source.indexOf('?>', open);
      if (end < 0 || !/^<\?xml[\s?]/.test(source.slice(open, open + 6)) || open !== source.search(/\S/)) {
        throw new DiagramXmlError('Processing instructions are not allowed.');
      }
      index = end + 2;
    } else if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open);
      if (end < 0) {
        throw new DiagramXmlError('A comment is not closed.');
      }
      index = end + 3;
    } else if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open);
      const parent = stack[stack.length - 1];
      if (end < 0 || !parent) {
        throw new DiagramXmlError('A CDATA section is not closed or sits outside the root.');
      }
      parent.text += source.slice(open + 9, end);
      index = end + 3;
    } else if (source.startsWith('</', open)) {
      const end = source.indexOf('>', open);
      const qname = source.slice(open + 2, end).trim();
      const frame = stack.pop();
      if (end < 0 || !frame || frame.qname !== qname) {
        throw new DiagramXmlError(`The closing tag ${qname} does not match.`);
      }
      const element = close(frame);
      const parent = stack[stack.length - 1];
      if (parent) {
        parent.children.push(element);
      } else {
        root = element;
      }
      index = end + 1;
    } else if (source.startsWith('<!', open)) {
      throw new DiagramXmlError('Declarations are not allowed.');
    } else {
      let cursor = open + 1;
      let quote = '';
      while (cursor < source.length && (quote || source[cursor] !== '>')) {
        if (quote) {
          if (source[cursor] === quote) {
            quote = '';
          }
        } else if (source[cursor] === '"' || source[cursor] === "'") {
          quote = source[cursor];
        }
        cursor += 1;
      }
      if (cursor >= source.length) {
        throw new DiagramXmlError('A tag is not closed.');
      }
      const inner = source.slice(open + 1, cursor);
      const selfClosing = inner.endsWith('/');
      const body = selfClosing ? inner.slice(0, -1) : inner;
      const match = /^([^\s/>]+)/.exec(body);
      if (!match || !NAME.test(match[1])) {
        throw new DiagramXmlError('A tag has no valid name.');
      }
      if (root) {
        throw new DiagramXmlError('There is more than one root element.');
      }
      count += 1;
      if (count > caps.elements || stack.length + 1 > caps.depth) {
        throw new DiagramXmlError(`The document has more than ${caps.elements.toLocaleString('en-US')} elements or is nested deeper than ${caps.depth}.`);
      }
      const raw: Record<string, string> = {};
      const attributes = /\s+([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let rest = body.slice(match[1].length);
      let attribute: RegExpExecArray | null;
      let consumed = 0;
      while ((attribute = attributes.exec(rest))) {
        const key = attribute[1];
        if (!NAME.test(key) && !/^xmlns(:[A-Za-z_][\w.-]*)?$/.test(key)) {
          throw new DiagramXmlError(`The attribute ${key} has no valid name.`);
        }
        if (key in raw) {
          throw new DiagramXmlError(`The attribute ${key} is repeated.`);
        }
        raw[key] = decode(attribute[3] ?? attribute[4]);
        consumed = attributes.lastIndex;
      }
      rest = rest.slice(consumed);
      if (rest.trim()) {
        throw new DiagramXmlError('A tag has malformed attributes.');
      }
      if (Object.keys(raw).length > caps.attributes) {
        throw new DiagramXmlError(`A tag has more than ${caps.attributes} attributes.`);
      }
      const parent = stack[stack.length - 1];
      const prefixes = new Map(parent?.prefixes ?? [['', '']]);
      for (const [key, value] of Object.entries(raw)) {
        if (key === 'xmlns') {
          prefixes.set('', value);
        } else if (key.startsWith('xmlns:')) {
          prefixes.set(key.slice(6), value);
        }
      }
      const frame: Frame = { qname: match[1], prefixes, raw, children: [], text: '' };
      if (selfClosing) {
        const element = close(frame);
        if (parent) {
          parent.children.push(element);
        } else {
          root = element;
        }
      } else {
        stack.push(frame);
      }
      index = cursor + 1;
    }
  }
  if (stack.length > 0 || !root) {
    throw new DiagramXmlError('The document ends before its root element closes.');
  }
  return root;
}

/** Escapes text for XML content and attributes. */
export function escapeDiagramXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
