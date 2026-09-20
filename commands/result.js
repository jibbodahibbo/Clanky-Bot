const { Op } = require("sequelize");
const { Schedules, Results } = require("../dbInit");
const discord = require("../byb-bot.js").discord;
const twitterCommands = require("../twitterCommands.js");
const fetch = require("node-fetch");
/**
 *
 * @param {*} args
 *  an object with structure:
 *   {
 *     "league": String ("lulu" or "paste"),
 *     "coach": String (2 character code),
 *     "game_num": Number,
 *   }
 *
 * @description checks the database to see if the other game result is already
 *  posted
 * @returns the data from the other game result if it exists, or null if it doesn't
 *  Other result data should have structure:
 *  {
 *     "league": String ("lulu" or "paste"),
 *     "coach": String (2 character code),
 *     "game_num": Number,
 *     "images": String[] (list of image urls)
 *  }
 */
async function getResultPair(args, test_response = false) {
	if (test_response) {
		return {
			league: "lulu",
			coach: "BB",
			game_num: 7,
			images: [
				"https://cdn.discordapp.com/attachments/730180658747670579/733442478102937690/Screen_Shot_2020-07-02_at_5.31.12_PM.png",
			],
		};
	}
try{
	const sched = await Schedules.findOne({
		where: {
			league: args.league,
			game_num: args.game_num,
			[Op.or]: [
				{ away_coach_id: args.coach },
				{ home_coach_id: args.coach },
			],
		},
	});

	let opponent = "";
	if (sched.away_coach_id == args.coach) {
		opponent = sched.home_coach_id;
	} else {
		opponent = sched.away_coach_id;
	}

	const other_result = await Results.findOne({
		where: {
			league: args.league,
			game_num: args.game_num,
			coach: opponent,
		},
	});


  if (other_result){
	const complete_game = await Schedules.update({ game_complete: true },
	  { where:{
		league: args.league ,
		game_num:args.game_num,
		[Op.or]: [{ away_coach_id: other_result.coach }, { home_coach_id: other_result.coach }],
		[Op.or]: [{ away_coach_id: args.coach }, { home_coach_id: args.coach }]
		}
	  });
	  return other_result;
  }else{
	return null;
  }
}catch (e){
	return null;
  }

}

/**
 *
 * @param {*} args
 *  an object with structure:
 *   {
 *     "league": String ("lulu" or "paste"),
 *     "coach": String (2 character code),
 *     "game_num": Number,
 *     "images": String[] (list of image urls)
 *   }
 *
 * @description saves the current result to the database
 * @returns void (maybe true or false for success/failure to write to the db)
 */

async function saveResult(result, testing=false) {
	if (testing) {
		return;
	}
	else {
		const r = await Results.create({

			league: result.league,
			coach: result.coach,
			game_num: result.game_num,
			images: result.images,
			logs: result.logs,
		});

	}
}

/**
 *
 * @param {*} args
 *  an object with structure:
 *   {
 *     "league": String ("lulu" or "paste"),
 *     "coach": String (2 character code),
 *     "game_num": Number,
 *   }
 *
 * @description retrieves schedule data about a given game such as the roles of
 *  coaches, coach IDs, and who is home and away
 * @returns the schedule if it exists, or null if it doesn't
 *  Schedule data should have structure:
 *  {
 *     "away_coach_id": String (2 character code),
 *     "away_role_id": String,
 *     "home_coach_id": String (2 character code),
 *     "home_role_id": String,
 *  }
 */
async function getScheduleData(args, test_response = false) {
	if (test_response) {
		return {
			away_coach_id: "IN",
			away_role_id: "<@&735310865284333651>", // TODO: change to valid role id for this server
			home_coach_id: "BB",
			home_role_id: "<@&735310832090742865>", // TODO: change to valid role id for this server
		};
	}
try{
	const sched = await Schedules.findOne({
		where: {
			league: args.league,
			game_num: args.game_num,
			[Op.or]: [
				{ away_coach_id: args.coach },
				{ home_coach_id: args.coach },
			],
		},
	});

	return {
		away_coach_id: sched.away_coach_id,
		home_coach_id: sched.home_coach_id,
		away_role_id: sched.away_role_id,
		home_role_id: sched.home_role_id,
	};
}catch (e){
	return null;
  }

}

async function clearResults(args){
  const deletion = await Results.destroy({
	where: {league: args[1],
			coach: args[3],
			game_num: args[2],
			},
  });
}

//Add Channel ID's here.
let other_results_id = "755833854568169613" //side seasons and others.
let results_channel_id = "911813193960149002"; // S10 Results Channel (All season results)
let tournament_channel_id = "562721686164733979"; // Tournament Channel
let test_channel_id = "733773776357163079"; // id in test server
let VFBL_channel_id ="755833854568169613";//Visserys Football League
let dbsl_channel_id = "1392669498078920824"; // discord backyard soccer league 

module.exports = {

	name: "result",
	description: "Result",
	async execute(message, args, client) {
		let coach_regex = RegExp("([A-Z0-9!-~][A-Z0-9!-~])");  //allow numbers 0-9
		let coach = "";
		let league_list = ["lulu", "paste","rp","5050","jorge","hrd","s7","vbfl","s8","s9","w3","smokey01",
			"smokey03","boss03","boss01","funnybones01","funnybones03","maddog01","maddog02","maddog03","dbsl","axeman01","axeman02","axeman03","dbsla","dbslp","dbslwc","dbslko","stretch01","stretch02","stretch03","dbslp5","dbsla5","dbslcc5"]; //must be lowercase
		let league_list_string = league_list.join("|");
		let league_regex = RegExp(`\\b(${league_list_string})\\b`, "i"); // Word boundary to avoid partial matches
		let game_num_regex = RegExp("\\bG([0-9]+)\\b", "i"); // Word boundary for exact match
		let game_score_regex = RegExp("([0-9]+)-([0-9]+)");		
		let league = "";
		let game_num = "";
		let player_score = "";
		let computer_score = "";
		let images = [];
		const enforcing_score = false;
		const example_command =
			"`!result [league name] [coach initials] G[game number] [your score] - [their score]`";
		const color_unrecorded = 13632027;
		const color_recorded = 4289797;
		const color_pending = 16312092;

///Clearing a result
	if (args[0] == "delete"){
		 if (message.member.roles.cache.find(role => role.name == 'Commissioner') || message.member.roles.cache.find(role => role.name == 'Codehead')) {
	  await clearResults(args);
		return message.reply("deleted");
	  }
	}
  //Commisioner spying on a result. notifies test-lab channel
	if (args[0]=="spy"){
	   if (message.member.roles.cache.find(role => role.name == 'Commissioner') || message.member.roles.cache.find(role => role.name == 'Codehead')){
			console.log("spy attempt made");
			let spy_item;
			try{
				spy_item = await Results.findOne({
					where: {
						league: args[1],
						coach: args[2],
					game_num: args[3]
					}
				})
			  client.users.cache
				.get(message.author.id)
				.send(spy_item.images[0]);
			  ;

			}catch (e){
			  console.log("none found");
				return null;
			  }
			client.channels.cache.get("741308777357377617").send(message.author +" has spied on " + args[1] + " " + args[2] +" "+ args[3]);
			  return;
		}
	}

		// make sure this is a dm. If not, let the user know they need to send a dm
		if (message.guild !== null) {
			message.reply(
				"`!result` commands can only be sent directly to this bot"
			);
			client.users.cache
				.get(message.author.id)
				.send("You can send `!result` commands to me here!");
			return;
		}

		// extract coach
		if (coach_regex.test(message.content)) {
			coach = message.content.match(coach_regex);
			coach = args[1];
		} else {
			message.reply(
				"Your result is missing a coach! Your message should look like this:"
			);
			message.reply(example_command);
			return;
		}
		// extract league
		if (league_regex.test(message.content)) {
			league = message.content.match(league_regex);
			league = league[1].toLowerCase();   //Converts all leagues to lowercase.
		} else {
			message.reply(
				"Your result is missing a league! Your message should look like this:"
			);
			message.reply(example_command);
			return;
		}
		// extract game number
		if (game_num_regex.test(message.content)) {
			game_num = message.content.match(game_num_regex);
			game_num = game_num[1];
		} else {
			message.reply(
				"Your result is missing a game number! Your message should look like this:"
			);
			message.reply(example_command);
			return;
		}

		// extract score
		if (game_score_regex.test(message.content)) {
			let game_score_result = message.content.match(game_score_regex);
			player_score = game_score_result[1];
			computer_score = game_score_result[2];
		} else {
			if (enforcing_score) {
				message.reply(
					"Your result is missing a score! Your message should look like this:"
				);
				message.reply(example_command);
				return;
			}
		}

		// extract images and log
		let logs = "";
		let logEntries = [];
		if (message.attachments.size > 0) {
			for (attachment of message.attachments.values()) {
				const name = attachment.name.toLowerCase();

				if (name.endsWith(".txt") || name.endsWith(".log")) {
					const response = await fetch(attachment.url);
					const text = await response.text();
					logEntries.push({
						type: "text",
						name,
						content: text,
					});
				} else if (name.endsWith(".zip")) {
					const response = await fetch(attachment.url);
					const arrayBuffer = await response.arrayBuffer();
					logEntries.push({
						type: "zip",
						name,
						content: Buffer.from(arrayBuffer).toString("base64"),
					});
				} else if (
					name.endsWith(".png") ||
					name.endsWith(".jpg") ||
					name.endsWith(".jpeg") ||
					name.endsWith(".gif") ||
					name.endsWith(".webp") || 
					name.endsWith(".bmp") || 
					name.endsWith(".tiff")
				) {
					images.push(attachment.attachment);
				}
			}
			if (logEntries.length > 0) {
				const hasZip = logEntries.some((entry) => entry.type === "zip");
				if (hasZip) {
					logs = JSON.stringify({ entries: logEntries });
				} else {
					for (const entry of logEntries) {
						logs += `\n\n--- ${entry.name} ---\n\n${entry.content}`;
					}
				}
			}
		} else if (images.length == 0) {
			await message.reply(
				"Your result still needs a screenshot! Reply with one to add it."
			);
			const authorFilter = (response) => {
				return (
					response.author.id === message.author.id &&
					response.attachments.size > 0
				);
			};
			let screenshotResponses;
			try {
				screenshotResponses = await message.channel.awaitMessages(
					authorFilter,
					{ max: 1, time: 300000, errors: ["time"] }
				);
				images.push(
					screenshotResponses.first().attachments.first().attachment
				);
			} catch (errorScreenshotResponses) {
				message.reply(
					"I didn't get a message with a screenshot. Try submitting your result again."
				);
				return;
			}
		}

		// build result object
		let result_obj = {
			league: league,
			coach: coach,
			game_num: game_num,
			images: images,
			logs: logs || null,
		};

		// send result summary reply
		// message.reply(
		//     `Saved your result:\n` +
		//     `**League:** ${league}\n` +
		//     `**Coach:** ${coach}\n` +
		//     `**Game:** ${game_num}\n` +
		//     `**Score:** ${player_score}-${computer_score}\n`
		// );
		let resultSummaryEmbed = new discord.MessageEmbed()
			.setColor(color_pending)
			.addFields(
				{ name: "League", value: league, inline: true },
				{ name: "Coach", value: coach, inline: true },
				{ name: "Game", value: game_num, inline: true },
				{ name: "Score", value: `${player_score}-${computer_score}` }
			)
			.setImage(result_obj.images[0])

			.setTimestamp();

		let resultSummaryMessage = await message.author.send(
			"This is your result. React with ✅ if it looks right, or ❌ to cancel. Submitting in 15 seconds...",
			{ embed: resultSummaryEmbed }
		);

		await resultSummaryMessage.react("✅");
		await resultSummaryMessage.react("❌");

		const filter = (reaction, user) => {
			return (
				(reaction.emoji.name === "✅" ||
					reaction.emoji.name === "❌") &&
				user.id === message.author.id
			);
		};

		let collected;
		try {
			collected = await resultSummaryMessage.awaitReactions(filter, {
				max: 1,
				time: 15000,
				errors: ["time"],
			});
		} catch (errorCollected) {
			collected = errorCollected;
			collected.set("✅", {});
			// resultSummaryMessage.reactions.removeAll();
		}

		if (collected.has("✅")) {
			// save to db
			await resultSummaryMessage.edit("Sending...");
			await saveResult(result_obj).catch((error) => {
				throw error;
			});

			await resultSummaryMessage.edit("Your result was recorded", {
				embed: resultSummaryEmbed.setColor(color_recorded),
				reactions: {},
			});
		} else if (collected.has("❌")) {
			await resultSummaryMessage.edit("This result was canceled", {
				embed: resultSummaryEmbed.setColor(color_unrecorded),
				reactions: {},
			});
			return;
		}

		// check db for result pair
		let result_pair_query = {
			league: league,
			coach: coach,
			game_num: game_num,
		};

		let result_pair_obj = await getResultPair(result_pair_query);

		// if it's there, build and send a summary to the results channel
		if (result_pair_obj != null) {


	  // TODO: Replace with league registration obj.
	  // add other league channels here.
	  let channel;
	  if (result_obj.league == "rp" ||result_obj.league == "5050" ){
		channel = client.channels.cache.get(tournament_channel_id);
	  }else if (result_obj.league == "vbfl"){
		channel = client.channels.cache.get(VFBL_channel_id);
	  }else if (result_obj.league == "dbsl"|| result_obj.league == "dbsla"|| result_obj.league == "dbslp"|| result_obj.league == "dbslwc"|| result_obj.league == "dbslko" || result_obj.league == "dbslp5"|| result_obj.league == "dbsla5"|| result_obj.league == "dbslcc5"){
		channel = client.channels.cache.get(dbsl_channel_id);	
	  }else if (result_obj.league=="w3"){
				channel = client.channels.cache.get(other_results_id);
	  }else{
		channel = client.channels.cache.get(results_channel_id);
	  }



			// get additional game data from schedule
			let schedule_data_query = {
				league: result_obj.league,
				coach: result_obj.coach,
				game_num: result_obj.game_num,
			};
			let game_schedule_data = await getScheduleData(
				schedule_data_query
			).catch((error) => {
				throw error;
			});

			if (game_schedule_data != null) {
				let away_result_obj = game_schedule_data.away_role_id;
				let home_result_obj = game_schedule_data.home_role_id;

				if (result_obj.coach == game_schedule_data.away_coach_id) {
					away_result_obj = result_obj;
					home_result_obj = result_pair_obj;
				} else {
					away_result_obj = result_pair_obj;
					home_result_obj = result_obj;
				}

				let awayMessage =
					`**${league.toUpperCase()} Game ${game_num} - ${game_schedule_data.away_role_id} vs. ${game_schedule_data.home_role_id}**\n`;
					// `Away: ${game_schedule_data.away_role_id}`;

				const awayObject = {
					description: `**${game_schedule_data.away_role_id}** *(${game_schedule_data.away_coach_id})*`,
					image: {
						url: away_result_obj.images[0],
					},
					timestamp: new Date().getTime(),
				};
				// let homeMessage = `Home: ${game_schedule_data.home_role_id}`;
				const homeObject = {
					description: `**${game_schedule_data.home_role_id}** *(${game_schedule_data.home_coach_id})*`,
					image: {
						url: home_result_obj.images[0],
					},
					timestamp: new Date().getTime(),
				};
				channel.send(awayMessage, { embed: awayObject }).then(() => {
					channel.send("", { embed: homeObject });
				});


					let tempLogChannel = client.channels.cache.get("741308777357377617");
				const sendLogFiles = (resultData, coachId) => {
					const logsField = resultData.logs;
					if (!logsField) {
						return;
					}
					let files = [];
					let parsedLogs = null;
					try {
						parsedLogs = JSON.parse(logsField);
					} catch (err) {
						parsedLogs = null;
					}
					if (parsedLogs && Array.isArray(parsedLogs.entries)) {
						for (const entry of parsedLogs.entries) {
							if (entry.type === "zip") {
								files.push({
									attachment: Buffer.from(entry.content, "base64"),
									name: entry.name,
								});
							} else {
								files.push({
									attachment: Buffer.from(entry.content, "utf-8"),
									name: entry.name,
								});
							}
						}
					} else {
						files.push({
							attachment: Buffer.from(logsField, "utf-8"),
							name: `${result_obj.league}_${result_obj.game_num}_${coachId}_log.txt`,
						});
					}
					tempLogChannel.send({
						content: `Log from ${coachId} for ${result_obj.league} Game ${result_obj.game_num}`,
						files,
					});
				};

				// AWAY log
				if (away_result_obj.logs) {
					sendLogFiles(away_result_obj, game_schedule_data.away_coach_id);
				}

				// HOME log
				if (home_result_obj.logs) {
					sendLogFiles(home_result_obj, game_schedule_data.home_coach_id);
				}

				//twitterCommands.tweetResult(client, game_schedule_data, away_result_obj, home_result_obj);
			} else {
				throw Error(
					`Schedule data was null for this query: ${schedule_data_query}`
				);
			}
		}
		// if it's not, do nothing
	// add other league channels here.
		else {
	  let channel;
	  if (result_obj.league == "rp" || result_obj.league == "5050"){
		channel = client.channels.cache.get(tournament_channel_id);
	  }else if (result_obj.league == "vbfl"){
		channel = client.channels.cache.get(VFBL_channel_id);
	  }else if (result_obj.league == "dbsl"|| result_obj.league == "dbsla"|| result_obj.league == "dbslp"|| result_obj.league == "dbslwc"|| result_obj.league == "dbslko"|| result_obj.league == "dbslp5"|| result_obj.league == "dbsla5"|| result_obj.league == "dbslcc5"){
		channel = client.channels.cache.get(dbsl_channel_id);
	  }else if (result_obj.league=="w3"){
		channel = client.channels.cache.get(other_results_id);
	  }else{
		channel = client.channels.cache.get(results_channel_id);
	  }
		channel.send( result_pair_query.league +' '+ result_pair_query.coach + ' Game: ' +result_pair_query.game_num + " has been submitted by " + message.author.username);

		}
	},
};
