import { runLayoutJob } from './viewLayout'

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, value: runLayoutJob(data.job) })
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error?.stack || error) })
  }
}
