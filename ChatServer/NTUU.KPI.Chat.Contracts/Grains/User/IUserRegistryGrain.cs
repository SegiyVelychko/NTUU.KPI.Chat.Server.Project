using NTUU.KPI.Chat.Contracts.Models.ValueTypes;

namespace NTUU.KPI.Chat.Contracts.Grains.User;

/// <summary>
/// Singleton grain that maintains a global directory of all users who have
/// ever connected. Used to power the "New Direct" people picker on the client.
/// Key: "registry" (fixed singleton key).
/// </summary>
[Alias("NTUU.KPI.Chat.Contracts.Grains.IUserRegistryGrain")]
public interface IUserRegistryGrain : IGrainWithStringKey
{
    /// <summary>
    /// Registers or updates a user's entry in the directory.
    /// Called whenever a user sets their display name.
    /// </summary>
    [Alias("UpsertAsync")]
    Task UpsertAsync(UserEntry entry);

    /// <summary>
    /// Returns all known users, ordered by display name.
    /// </summary>
    [Alias("GetAllAsync")]
    Task<UserEntry[]> GetAllAsync();
}
