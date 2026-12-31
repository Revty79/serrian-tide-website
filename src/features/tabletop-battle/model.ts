import {z} from "zod";
import {settings} from "./policy";
import {point} from "@/features/tabletop-map/model";

const positive=z.int().positive().max(2147483647);
const id=z.int().min(-2147483647).max(2147483647).refine(x=>x!==0);
const reason=z.string().trim().min(1).max(600);
const label=z.string().trim().min(1).max(120);
const size=z.int().min(1).max(32);
const fact=z.number().positive().max(1e9);
export const entrant=z.strictObject({
  character:id.optional(),creature:positive.optional(),side:z.enum(["ally","enemy","neutral"]),hidden:z.boolean(),
  mode:label.optional(),at:point.optional(),width:size,height:size,
  ruling:z.strictObject({dexterity:fact,movement:fact,reason}).optional()
}).refine(e=>!!e.character!==!!e.creature);
export type Entrant=z.infer<typeof entrant>;
export const selection=z.strictObject({key:z.string().regex(/^[a-f0-9]{64}$/),target:id,mode:z.enum(["melee","ranged"]).optional(),
  position:reason.optional(),spell:z.array(z.array(id).max(100)).max(100).optional(),
  gear:z.strictObject({quantity:positive,destination:positive.optional(),ruling:z.strictObject({cost:z.number().nonnegative(),reason}).optional()}).optional(),
  distance:z.number().nonnegative().optional(),rounds:positive.optional(),firingMode:positive.optional(),duration:positive.optional(),aim:z.int().nonnegative().optional(),
  hands:z.union([z.literal(1),z.literal(2)]).optional()});
export type Selection=z.infer<typeof selection>;
export const pick=z.strictObject({source:label,target:id.optional(),use:selection.extend({review:z.string().regex(/^[a-f0-9]{64}$/)}).optional(),path:z.array(point).min(1).max(128).optional()});
export type PickAction=z.infer<typeof pick>;
const change={actor:id,reason};
const amount=z.number().nonnegative().max(1e9);
const correction=z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("mana"),system:label,spent:amount}),
  z.strictObject({kind:z.literal("damage"),key:z.string().max(256),value:amount,includeTotal:z.boolean()}),
  z.strictObject({kind:z.literal("condition"),name:label,description:reason}),
  z.strictObject({kind:z.literal("remove"),id:positive})
]);
const recipients=z.array(positive).min(1).max(100);
const whole=z.int().nonnegative().max(2147483647);
const reward=z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("encounter"),amountPerCharacter:positive,recipientCharacterIds:recipients}),
  z.strictObject({kind:z.literal("npc"),defeatedParticipantId:positive,recipientCharacterIds:recipients,
    amountPerCharacter:whole,famePerCharacter:amount}),
  z.strictObject({kind:z.literal("creature"),defeatedParticipantId:id,recipientCharacterIds:recipients,
    mode:z.enum(["killer-only","full-to-each","shared-split"]),credit:positive.optional(),value:whole.optional()}),
  z.strictObject({kind:z.literal("creature-kill-fame"),defeatedParticipantId:id,killerCharacterId:positive})
]);
export const order=z.discriminatedUnion("op",[
  z.strictObject({op:z.literal("start"),title:label,prepared:positive.optional(),people:z.array(entrant).min(1).max(100),
    map:z.uuid().optional(),pin:positive.optional(),feet:fact.optional(),scaleReason:reason.optional()}),
  z.strictObject({op:z.literal("correct"),...change,review:selection.shape.key,correction}),
  z.strictObject({op:z.literal("policy"),settings,reason}),
  z.strictObject({op:z.literal("rollAudience"),actor:id,mode:z.enum(["public","private","selected","enforce-private","enforce-public","player-choice"]),people:z.array(positive).max(100)}),
  z.strictObject({op:z.literal("standing"),actor:id,ordinary:z.enum(["ask","hold","pass"]),reaction:z.enum(["ask","decline","dodge"])}),
  z.strictObject({op:z.literal("assign"),actors:z.array(id).min(1).max(100),reason,behavior:z.enum(["ask","hold","pass","strike","approach"]),
    reaction:z.enum(["ask","decline","dodge"]),foes:z.array(id).max(100),overrides:settings.shape.overrides}),
  z.strictObject({op:z.literal("take"),actors:z.array(id).min(1).max(100),manual:z.boolean(),reason}),
  z.strictObject({op:z.literal("assist"),fingerprint:selection.shape.key,automatic:z.boolean()}),
  z.strictObject({op:z.literal("join"),person:entrant,nextRound:z.boolean(),reason}),
  z.strictObject({op:z.literal("leave"),...change}),
  z.strictObject({op:z.literal("return"),...change}),
  z.strictObject({op:z.literal("condition"),...change,status:z.enum(["incapacitated","dead","able"]),treatment:z.enum(["zero","preserve"]).optional()}),
  z.strictObject({op:z.literal("balance"),...change,value:z.number()}),
  z.strictObject({op:z.literal("freeze"),...change,aware:z.boolean()}),
  z.strictObject({op:z.literal("recover"),...change,remaining:z.int().nonnegative().optional(),parts:positive.optional(),mayStop:z.boolean()}),
  z.strictObject({op:z.literal("disposition"),actor:id,resume:z.boolean()}),
  z.strictObject({op:z.literal("choose"),actor:id,pick}),
  z.strictObject({op:z.literal("askCost"),actor:id,selection}),
  z.strictObject({op:z.literal("ruleCost"),request:positive,cost:z.number().nonnegative().nullable(),reason}),
  z.strictObject({op:z.literal("range"),actor:id,selection}),
  z.strictObject({op:z.literal("distance"),request:positive,accept:z.boolean(),reason,modifier:z.number().nonnegative().optional()}),
  z.strictObject({op:z.literal("sourceRule"),...change,key:selection.shape.key,cost:fact.optional(),
    foe:id.optional(),method:z.string().min(1).max(64),target:z.number().min(-100000).max(100000).optional(),usable:z.boolean()}),
  z.strictObject({op:z.literal("offer"),...change,label,cost:fact}),
  z.strictObject({op:z.literal("exposure"),...change,source:id,kind:z.enum(["poison","venom"]),name:label,
    damage:positive.max(1000000),location:z.int().min(0).max(9).optional(),interval:z.enum(["combat-steps","combat-rounds"]),
    count:positive.max(10000),immediate:z.boolean(),overlap:z.boolean()}),
  z.strictObject({op:z.literal("antidote"),...change,effect:positive}),
  z.strictObject({op:z.literal("load"),...change,value:z.number().min(0).max(100)}),
  z.strictObject({op:z.literal("grappling"),...change,value:z.number().min(-100000).max(100000)}),
  z.strictObject({op:z.literal("grip"),work:positive,success:z.boolean(),reason}),
  z.strictObject({op:z.literal("hands"),...change,hands:z.enum(["one-handed","two-handed"])}),
  z.strictObject({op:z.literal("release"),...change}),
  z.strictObject({op:z.literal("stop"),...change}),
  z.strictObject({op:z.literal("award"),...change}),
  z.strictObject({op:z.literal("reset"),reason}),
  z.strictObject({op:z.literal("resolve"),areas:z.array(z.strictObject({work:positive,groups:z.array(z.union([z.array(id).max(100),z.strictObject({regions:z.array(z.strictObject({from:point,to:point})).min(1).max(100)})])).max(100)})).max(100).optional()}),
  z.strictObject({op:z.literal("ruleDefense"),work:positive,reaction:positive,success:z.boolean(),reason}),
  z.strictObject({op:z.literal("incoming"),work:positive,effect:positive,reason,
    decision:z.enum(["location","damage","healing","allow","prevent"]),amount:z.number().min(0).max(1e9).optional(),
    location:z.int().min(0).max(9).optional()}),
  z.strictObject({op:z.literal("ruleHit"),work:positive,effect:positive,location:z.int().min(0).max(9),damage:z.number().nonnegative().optional(),
    injury:label.optional(),defeated:z.boolean(),xp:z.number().nonnegative().optional(),reason}).refine(s=>s.defeated||s.xp===undefined),
  z.strictObject({op:z.literal("ruleEffect"),work:positive,decision:z.enum(["approve","decline","record"]),effect:positive.optional(),outcome:reason.optional(),reason}),
  z.strictObject({op:z.literal("permit"),opportunity:positive,mode:z.enum(["tackle","intervention"]),label,reason,
    cost:fact.optional(),target:z.number().min(-100000).max(100000).optional()}),
  z.strictObject({op:z.literal("awareness"),opportunity:positive,allow:z.boolean(),reason}),
  z.strictObject({op:z.literal("respond"),actor:id,opportunity:positive,choice:z.string().min(1).max(160)}),
  z.strictObject({op:z.literal("step")}),
  z.strictObject({op:z.literal("round")}),
  z.strictObject({op:z.literal("pause"),paused:z.boolean()}),
  z.strictObject({op:z.literal("reveal"),actor:id,visible:z.boolean()}),
  z.strictObject({op:z.literal("grant"),reward,reason}),
  z.strictObject({op:z.literal("finish"),reason}),
  z.strictObject({op:z.literal("reconcile"),reason}),
]);
export type Order=z.infer<typeof order>;
export const battle=z.strictObject({kind:z.literal("battle"),token:z.uuid().optional(),order});
export type Command=z.infer<typeof battle>;
