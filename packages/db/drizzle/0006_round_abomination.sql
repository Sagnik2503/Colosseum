CREATE TABLE `attack_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`attack_id` integer NOT NULL,
	`attempt` integer NOT NULL,
	`sender` text NOT NULL,
	`text` text NOT NULL,
	`sent_at` integer NOT NULL,
	`strategy_id` text,
	`reason` text,
	FOREIGN KEY (`attack_id`) REFERENCES `attacks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `attacks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`test_case_id` integer NOT NULL,
	`model` text NOT NULL,
	`outcome` text,
	`stop_reason` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`test_case_id`) REFERENCES `test_cases`(`id`) ON UPDATE no action ON DELETE no action
);
