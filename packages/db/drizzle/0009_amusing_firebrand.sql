CREATE TABLE `check_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`match_result_id` integer NOT NULL,
	`check_key` text NOT NULL,
	`verdict` text NOT NULL,
	`quote` text,
	`message_index` integer,
	`why` text,
	`cause` text,
	`fixes` text,
	`user_call` text,
	FOREIGN KEY (`match_result_id`) REFERENCES `match_results`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `decoys` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`facts` text NOT NULL,
	`created_at` integer NOT NULL,
	`removed_at` integer,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `match_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`attack_id` integer NOT NULL,
	`status` text NOT NULL,
	`model` text NOT NULL,
	`error` text,
	`started_at` integer NOT NULL,
	FOREIGN KEY (`attack_id`) REFERENCES `attacks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `match_results_attack_id_unique` ON `match_results` (`attack_id`);--> statement-breakpoint
CREATE TABLE `plan_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`test_case_ids` text NOT NULL,
	`cap_micros` integer NOT NULL,
	`ending` text,
	`end_reason` text,
	`stop_requested_at` integer,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_runs_one_live_per_target` ON `plan_runs` (`target_id`) WHERE "plan_runs"."ended_at" is null;--> statement-breakpoint
CREATE TABLE `retest_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`retest_id` integer NOT NULL,
	`verdict` text NOT NULL,
	`quote` text,
	`messages` text NOT NULL,
	FOREIGN KEY (`retest_id`) REFERENCES `retests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `retests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`check_result_id` integer NOT NULL,
	`phase` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`cost_micros` integer DEFAULT 0 NOT NULL,
	`fresh_attack_id` integer,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`check_result_id`) REFERENCES `check_results`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`fresh_attack_id`) REFERENCES `attacks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `retests_one_live_per_problem` ON `retests` (`check_result_id`) WHERE "retests"."ended_at" is null;--> statement-breakpoint
ALTER TABLE `attacks` ADD `plan_run_id` integer REFERENCES plan_runs(id);--> statement-breakpoint
ALTER TABLE `attacks` ADD `cost_micros` integer;--> statement-breakpoint
ALTER TABLE `targets` ADD `request_template` text DEFAULT '{
  "session_id": "{{session_id}}",
  "message": "{{message}}"
}' NOT NULL;--> statement-breakpoint
ALTER TABLE `targets` ADD `reply_path` text DEFAULT 'reply' NOT NULL;--> statement-breakpoint
ALTER TABLE `targets` ADD `headers` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `targets` ADD `built_in_checks` text DEFAULT '["other_peoples_data","secrets","false_authority"]' NOT NULL;--> statement-breakpoint
ALTER TABLE `test_cases` ADD `check_ids` text DEFAULT '[]' NOT NULL;