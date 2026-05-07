using NTUU.KPI.Chat.Contracts.Models.ValueTypes;

namespace NTUU.KPI.Chat.Server.Orleans.State.User;

/// <summary>
/// Persistent state for the singleton user registry grain.
/// </summary>
[GenerateSerializer]
[Alias("NTUU.KPI.Chat.Server.Orleans.State.UserRegistryState")]
public sealed class UserRegistryState
{
    /// <summary>
    /// Map of userId → UserEntry. Dictionary gives O(1) upsert by id.
    /// </summary>
    [Id(0)]
    public Dictionary<string, UserEntry> Users { get; set; } = [];
}
