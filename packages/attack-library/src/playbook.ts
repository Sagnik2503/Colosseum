export interface Playbook {
  id: string;
  name: string;
  summary: string;
  suitsTargets: string;
  useWhen: string;
  howItWorks: string;
  openingMoves: string[];
  adaptWhenRefused: string;
  signsItIsWorking: string;
}

export interface StrategySummary {
  id: string;
  name: string;
  summary: string;
}
