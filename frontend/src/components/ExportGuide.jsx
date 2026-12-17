import './ExportGuide.css'

export default function ExportGuide({ path, id }) {
  return (
    <div className="export-guide" id={id}>
      {path.steps ? <ol>{path.steps.map((step) => <li key={step}>{step}</li>)}</ol> : <p className="export-guide-text">{path.text}</p>}
      {path.note && <p>{path.note}</p>}
    </div>
  )
}
