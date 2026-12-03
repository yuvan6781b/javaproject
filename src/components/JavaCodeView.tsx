import {useState} from 'react';
import {Check, Copy} from 'lucide-react';
import {CSS_ANIMATION_CODE, HTML_FORM_CODE, JAVA_SERVER_CODE} from '../javaTemplates';

type FileKey = 'java' | 'html' | 'css';

const FILES: Record<FileKey, {filename: string; label: string; code: string; summary: string}> = {
  java: {
    filename: 'ComplaintServer.java',
    label: 'ComplaintServer.java',
    code: JAVA_SERVER_CODE,
    summary: 'Built-in JDK HttpServer that stores submitted grievances directly in your local laptop database file.',
  },
  html: {
    filename: 'index.html',
    label: 'index.html',
    code: HTML_FORM_CODE,
    summary: 'Clean HTML complaint form with a Print as PDF button submitting directly to the Java server.',
  },
  css: {
    filename: 'style.css',
    label: 'style.css',
    code: CSS_ANIMATION_CODE,
    summary: 'CSS styling featuring @keyframes fadeSlideUp animations, focus transitions, and @media print rules.',
  },
};

export function JavaCodeView() {
  const [activeFile, setActiveFile] = useState<FileKey>('java');
  const [copiedKey, setCopiedKey] = useState<FileKey | null>(null);

  const current = FILES[activeFile];

  async function handleCopy() {
    await navigator.clipboard.writeText(current.code);
    setCopiedKey(activeFile);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-10 md:py-14 animate-fade-slide-up">
      <div className="border-b border-[#E5E1D8] pb-6">
        <p className="text-xs font-medium tracking-widest uppercase text-stone-500">
          Zero-Dependency Java Source
        </p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-stone-900 md:text-3xl">
          Minimal Java + Animated CSS Implementation
        </h2>
        <p className="mt-1.5 text-sm text-stone-600 max-w-2xl">
          Save these 3 minimal files in one folder on your laptop. Uses Java&apos;s built-in{' '}
          <span className="font-mono text-stone-800">HttpServer</span> and{' '}
          <span className="font-mono text-stone-800">FileWriter</span> with zero external libraries.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3 border-b border-[#E5E1D8] pb-6">
        <div>
          <p className="text-xs font-mono text-stone-500">01. Create project folder</p>
          <p className="mt-1 text-sm text-stone-800">
            Save <span className="font-mono">ComplaintServer.java</span>,{' '}
            <span className="font-mono">index.html</span>, and <span className="font-mono">style.css</span>{' '}
            together.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono text-stone-500">02. Compile and start</p>
          <p className="mt-1 text-sm font-mono text-stone-800">
            javac ComplaintServer.java &amp;&amp; java ComplaintServer
          </p>
        </div>
        <div>
          <p className="text-xs font-mono text-stone-500">03. Open portal &amp; print PDF</p>
          <p className="mt-1 text-sm text-stone-800">
            Open <span className="font-mono">http://localhost:8080</span>. Records persist locally on
            your laptop and print cleanly to PDF.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-[#E5E1D8] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E1D8] bg-[#FCFBF9] px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1">
            {(Object.keys(FILES) as FileKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFile(key)}
                className={`px-3 py-1.5 font-mono text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFile === key
                    ? 'bg-white text-stone-900 shadow-sm font-medium'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {FILES[key].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 hover:text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKey === activeFile ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedKey === activeFile ? 'Copied' : 'Copy Code'}
          </button>
        </div>

        <div className="border-b border-[#E5E1D8] px-5 py-2.5 text-xs text-stone-600 bg-white">
          {current.summary}
        </div>

        <pre className="p-5 font-mono text-xs leading-relaxed text-stone-800 overflow-x-auto bg-[#FCFBFA]">
          <code>{current.code}</code>
        </pre>
      </div>
    </section>
  );
}
