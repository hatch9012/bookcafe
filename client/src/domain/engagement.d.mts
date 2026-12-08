import type {SocialState,TurnChoice} from './strategy.mjs'
export type OwnerChoice = TurnChoice & {engagement:string;close:boolean}
export function ownerChoice(input:string, prior?:SocialState, questions?:number): OwnerChoice
export function auditTurn(choice:OwnerChoice,reply:{type:string;strategy_id?:string;message:string}): {version:string;engagement:string;proposed:string;reportedCT:string;reportedDS?:string;closed:boolean;reason:string;findings:string[]}
export function reviewExport(data:unknown): {input:string;message:string;audit:ReturnType<typeof auditTurn>}[]
