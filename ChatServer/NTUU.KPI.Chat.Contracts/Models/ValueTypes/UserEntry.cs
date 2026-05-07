namespace NTUU.KPI.Chat.Contracts.Models.ValueTypes;

/// <summary>
/// Lightweight user descriptor used in the global user registry.
/// Only carries what the UI needs to render a people list: id + display name.
/// </summary>
[GenerateSerializer]
[Immutable]
[Alias("NTUU.KPI.Chat.Contracts.Models.ValueTypes.UserEntry")]
public sealed record UserEntry(string Id, string Name);
