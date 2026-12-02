import "server-only";
import {sql} from "drizzle-orm";
import type {DefinitionConstructorTransaction} from "./definition-constructor-service";
const columns={town:"town_id",place:"place_id",shop:"shop_id",npc:"npc_id",offering:"offering_id"}as const;
export async function gameplayDefinitionReferences(connection:Pick<DefinitionConstructorTransaction,"execute">,kind:keyof typeof columns,id:number){
 if(!(await connection.execute<{ready:boolean}>(sql`select to_regclass('public.world_gameplay_mapping') is not null ready`)).rows[0].ready)return 0;
 return Number((await connection.execute<{n:number}>(sql`select count(*)::int n from world_gameplay_mapping where ${sql.identifier(columns[kind])}=${id}`)).rows[0].n);
}
export async function assertNoGameplayDefinitionReference(connection:Pick<DefinitionConstructorTransaction,"execute">,kind:keyof typeof columns,id:number){if(await gameplayDefinitionReferences(connection,kind,id))throw new Error("This gameplay record is retained by a Campaign World identity and its history. Archive it to preserve those references; it cannot be permanently deleted.");}
