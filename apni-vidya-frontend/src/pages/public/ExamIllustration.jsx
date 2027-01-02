// Keep text, marks and the exam interface sharp at every display size.
const rows = (n) => Array.from({ length: n }, (_, i) => i)

function Computer() {
  return <g transform="translate(75 105) skewX(-4)">
    <rect x="-4" y="-4" width="548" height="350" rx="22" fill="url(#edge)" />
    <rect width="540" height="347" rx="19" fill="#101934" />
    <circle cx="270" cy="8" r="2.5" fill="#425071" />
    <rect x="13" y="16" width="514" height="314" rx="7" fill="#f1f5fc"/>
    <path d="M20 16H520Q527 16 527 23V62H13V23Q13 16 20 16" fill="url(#navy)" />
    <image href="/favicon.svg" x="30" y="25" width="35" height="26" />
    <text x="74" y="44" fontSize="15" fill="white" fontWeight="700">Apni Vidya</text>
    <text x="181" y="44" fontSize="14" fill="white">|　CBT Mock Test</text>
    <g transform="translate(407 26)" fill="white">
      <rect width="102" height="26" rx="7" fill="#fff" opacity=".14" />
      <circle cx="16" cy="13" r="7" fill="none" stroke="white" strokeWidth="1.5" />
      <path d="M16 8v5l3 2" fill="none" stroke="white" strokeWidth="1.5" />
      <text x="31" y="18" fontSize="13" fontWeight="600">00:42:18</text>
    </g>
    <rect x="28" y="77" width="325" height="238" rx="9" fill="white" />
    <text x="44" y="104" fontSize="14" fontWeight="800" fill="#115ef2">Question 08</text>
    <text x="251" y="104" fontSize="12" fill="#5d6e8b">Mathematics</text>
    <text x="44" y="136" fontSize="15" fontWeight="700">If  2x + 5 = 17, what is the value of x?</text>
    {['4','5','6','7'].map((value, i) => <g key={i} transform={`translate(44 ${152+i*37})`}>
      <rect width="292" height="30" rx="6" stroke={i===2?'#1d70ff':'#dfe6f1'} fill={i===2?'#edf5ff':'white'} />
      <circle cx="17" cy="15" r="7" fill={i===2?'#146aff':'white'} stroke={i===2?'#146aff':'#96a6be'} />
      {i===2 && <circle cx="17" cy="15" r="3" fill="white" />}
      <text x="37" y="20" fontSize="14" fontWeight="600">{value}</text>
    </g>)}
    <g transform="translate(366 77)">
      <rect width="145" height="238" rx="9" fill="white"/>
      <text x="12" y="27" fontSize="12" fontWeight="700">Question palette</text>
      {rows(16).map(i => <g key={i} transform={`translate(${12+i%4*31} ${40+Math.floor(i/4)*33})`}>
        <rect width="25" height="25" rx="5" fill={i===7?'#146aff':i<7?'#d9f8ed':'#f0f3f9'}/>
        <text x="12.5" y="17" fontSize="11" textAnchor="middle" fill={i===7?'white':i<7?'#008461':'#52627f'} fontWeight="700">{i+1}</text>
      </g>)}
      <rect x="12" y="190" width="121" height="32" rx="6" fill="#1767fc" />
      <text x="72" y="210" fontWeight="700" fill="white" textAnchor="middle" fontSize="11">Save &amp; next →</text>
    </g>
  </g>
}

function Sheet() {
  return <g transform="translate(517 216) rotate(12)" filter="url(#float)">
    <rect width="206" height="271" rx="10" y="6" fill="#b7caea" />
    <rect width="206" height="271" rx="10" y="3" fill="#eaf1ff" stroke="#becfee"/>
    <rect width="206" height="271" rx="10" fill="white" stroke="#dce7ff"/>
    <path d="M14 14h9v9h-9zM183 14h9v9h-9zM14 249h9v9h-9zM183 249h9v9h-9z"/>
    <text x="103" y="34" fontWeight="800" fontSize="15" textAnchor="middle">OMR Sheet</text>
    <path stroke="#2664dd" strokeWidth="2" d="M17 47H189" />
    {rows(2).map(col => <g key={col} transform={`translate(${14+col*90} 65)`}>
      {['A','B','C','D'].map((l,i) => <text key={i} x={24+i*16} fontSize="10" fontWeight="800" textAnchor="middle">{l}</text>)}
      {rows(10).map(i => <g key={i} transform={`translate(0 ${14+i*17})`}>
        <text y="3" x="11" textAnchor="end" fontSize="9" fontWeight="700">{i+1+col*10}</text>
        {rows(4).map(j => <circle key={j} cx={24+j*16} r="5.3" stroke="#365581" fill={j===(i*i+col+i*2+Math.floor(i/3))%4?'#122b55':'none'} />)}
      </g>)}
    </g>)}
    <rect x="-3" y="110" width="212" height="43" fill="url(#scan)" />
    <path stroke="#00baff" strokeWidth="3" strokeLinecap="round" d="M-6 153H212"/>
    <path d="M-2 104V91h13m184 0h13v13m0 67v13h-13m-184 0H-2v-13" fill="none" stroke="#096eff" strokeWidth="4" strokeLinecap="round" />
  </g>
}

export function ExamIllustration() {
  return <svg className="av-device" role="img" aria-label="Example of a timed CBT mathematics test, an OMR answer sheet and a student performance chart" viewBox="0 0 765 595" fill="#10254c">
    <defs>
      <linearGradient id="navy"><stop stopColor="#0b204e"/><stop offset="1" stopColor="#144697"/></linearGradient>
      <linearGradient id="edge" x2=".2" y2="1"><stop stopColor="#d6e0f2"/><stop offset=".13" stopColor="#657897"/><stop offset="1" stopColor="#242c45"/></linearGradient>
      <linearGradient id="deck" x2="0" y2="1"><stop stopColor="#a9b9d0"/><stop offset="1" stopColor="#eff5ff"/></linearGradient>
      <linearGradient id="lip" x2="0" y2="1"><stop stopColor="#cad6eb"/><stop offset=".45" stopColor="#8d9bb3"/><stop offset="1" stopColor="#39445f"/></linearGradient>
      <linearGradient id="scan" x2="0" y2="1"><stop stopColor="#00caff" stopOpacity="0"/><stop offset="1" stopColor="#00caff" stopOpacity=".45"/></linearGradient>
      <linearGradient id="fill" x2="0" y2="1"><stop stopColor="#0074ff" stopOpacity=".35"/><stop offset="1" stopColor="#0074ff" stopOpacity="0"/></linearGradient>
      <filter id="float" x="-70%" y="-60%" width="240%" height="240%">
        <feDropShadow dx="1" dy="14" stdDeviation="16" floodColor="#0c3c82" floodOpacity=".23"/>
        <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#123980" floodOpacity=".08"/>
      </filter>
      <pattern id="keys" width="26" height="9" patternUnits="userSpaceOnUse"><rect width="24" height="7" rx="1.6" fill="#303b52"/></pattern>
    </defs>
    <g transform="rotate(-4 370 290)">
      <g>
        <rect x="64" y="104" width="540" height="345" rx="20" filter="url(#float)" fill="#344161"/>
        <Computer />
        <path d="M49 442H590L650 502H1Z" fill="url(#deck)" />
        <path d="M67 450H576L612 482H38Z" fill="url(#keys)" />
        <path filter="url(#float)" d="M1 501H650Q647 517 623 518H30Q4 517 1 501" fill="url(#lip)"/>
        <path d="M248 501H395Q391 509 383 509H260Q250 509 248 501" fill="#7b8ba8"/>
      </g>
      <Sheet />
    </g>
    <g transform="translate(13 385)" filter="url(#float)">
      <rect width="219" height="151" rx="18" fill="white"/>
      <text x="18" y="29" fontSize="14" fontWeight="700">Performance</text>
      <text x="200" y="29" fontSize="11" textAnchor="end" fill="#5d7397">Sample</text>
      <text x="18" y="69" fontSize="31" fontWeight="800">86%</text>
      <g transform="translate(18 78)">
        <path d="M0 4H182M0 30H182M0 56H182" stroke="#dbe7f8" strokeDasharray="4 4"/>
        <path d="M0 47C18 44 29 21 44 29S65 41 86 23S110 29 130 20S158 1 182 3V62H0" fill="url(#fill)"/>
        <path d="M0 47C18 44 29 21 44 29S65 41 86 23S110 29 130 20S158 1 182 3" stroke="#106bff" strokeWidth="4" strokeLinecap="round" fill="none"/>
        <circle cx="182" cy="3" r="6" fill="#106bff" stroke="white" strokeWidth="2"/>
      </g>
    </g>
  </svg>
}
