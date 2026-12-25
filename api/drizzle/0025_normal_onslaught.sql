ALTER TABLE "pets" ADD COLUMN "slot" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "pets_one_alive_per_slot" ON "pets" USING btree ("owner_id","slot") WHERE "pets"."status" = 'alive';--> statement-breakpoint
DROP INDEX "pets_one_alive_per_owner";--> statement-breakpoint
ALTER TABLE "push_alerts" ADD COLUMN "pet_id" uuid;--> statement-breakpoint
-- Each player has one living pet at this point: the alerts going on are about it.
UPDATE "push_alerts" SET "pet_id" = "pets"."id" FROM "pets" WHERE "pets"."owner_id" = "push_alerts"."player_id" AND "pets"."status" = 'alive';--> statement-breakpoint
DELETE FROM "push_alerts" WHERE "pet_id" IS NULL;--> statement-breakpoint
ALTER TABLE "push_alerts" ALTER COLUMN "pet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "push_alerts" DROP CONSTRAINT "push_alerts_player_id_kind_pk";--> statement-breakpoint
ALTER TABLE "push_alerts" ADD CONSTRAINT "push_alerts_player_id_pet_id_kind_pk" PRIMARY KEY("player_id","pet_id","kind");--> statement-breakpoint
ALTER TABLE "push_alerts" ADD CONSTRAINT "push_alerts_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;
