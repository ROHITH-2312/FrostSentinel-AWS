import { Coffee, Timer, Shirt } from 'lucide-react'

const content = {
  en: {
    header: 'Winter safety briefing',
    tips: [
      ['Outdoor rotations', 'During cold and severe windows, rotate the guards at outdoor posts every two hours.'],
      ['Guardhouse supplies', 'Stock insulated gloves, windproof outer layers and warm drinks at the guardhouse.'],
      ['Warm-up breaks', 'In this shift plan, allow a 20-minute indoor break after each window below 6°C.'],
    ],
    notice: 'Rule-based cold-weather guidance for this shift. Follow your site’s cold-weather policy and supervisor instructions.',
  },
  hi: {
    header: 'सर्दियों में सुरक्षा',
    tips: [
      ['बाहरी ड्यूटी', 'ठंड और गंभीर ठंड के दौरान बाहरी चौकियों पर हर दो घंटे में गार्ड बदलें।'],
      ['चौकी पर ज़रूरी सामान', 'गार्ड रूम में गर्म दस्ताने, हवा से बचाने वाली जैकेट और गर्म पेय रखें।'],
      ['गर्म होने के लिए ब्रेक', 'इस शिफ्ट की योजना में 6°C से कम तापमान वाली हर ड्यूटी के बाद 20 मिनट का ब्रेक अंदर लें।'],
    ],
    notice: 'ये नियम-आधारित सुरक्षा सुझाव हैं। अपने कार्यस्थल की सुरक्षा नीति और सुपरवाइज़र के निर्देशों का पालन करें।',
  }
}
const icons = [Timer, Shirt, Coffee]

export default function RecommendationsPanel({language, onChangeLanguage}) {
  const copy = content[language]
  return <section className="glass surface" aria-labelledby="safety-title" lang={language}>
    <div className="surface-header">
      <h2 id="safety-title">{copy.header}</h2>
      <div className="segments languages" role="group" aria-label="Recommendation language">
        {['en','hi'].map(l => <button lang={l} key={l} aria-pressed={l === language} onClick={() => onChangeLanguage(l)}>
          {l === 'hi' ? 'हिन्दी' : 'English'}
        </button>)}
      </div>
    </div>
    <div className="tips-grid" aria-live="polite" key={language}>
      {copy.tips.map(([title, body], i) => {
        const Icon = icons[i]
        return <div key={title}><Icon size={35} strokeWidth={1.35}/><h3>{title}</h3><p>{body}</p></div>
      })}
    </div>
    <p className="hint">{copy.notice}</p>
  </section>
}
