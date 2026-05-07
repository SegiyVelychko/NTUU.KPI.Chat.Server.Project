using Ardalis.GuardClauses;
using NTUU.KPI.Chat.Contracts.Grains.User;
using NTUU.KPI.Chat.Contracts.Models.ValueTypes;
using NTUU.KPI.Chat.Server.Orleans.State.User;

namespace NTUU.KPI.Chat.Server.Orleans.Grains.User;

/// <summary>
/// Singleton grain that acts as a global user directory.
/// Keyed with the fixed string "registry".
/// </summary>
internal sealed class UserRegistryGrain(
    [PersistentState("user-registry", "chatStorage")] IPersistentState<UserRegistryState> state)
    : Grain, IUserRegistryGrain
{
    private readonly IPersistentState<UserRegistryState> _state = Guard.Against.Null(state);

    /// <inheritdoc />
    public async Task UpsertAsync(UserEntry entry)
    {
        ArgumentNullException.ThrowIfNull(entry);
        _state.State.Users[entry.Id] = entry;
        await _state.WriteStateAsync();
    }

    /// <inheritdoc />
    public Task<UserEntry[]> GetAllAsync()
    {
        var result = _state.State.Users.Values
            .OrderBy(u => u.Name, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        return Task.FromResult(result);
    }
}
