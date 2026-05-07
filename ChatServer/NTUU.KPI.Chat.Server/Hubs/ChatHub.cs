using Microsoft.AspNetCore.SignalR;
using NTUU.KPI.Chat.Contracts.Grains.User;
using NTUU.KPI.Chat.Contracts.Models.Entities;
using NTUU.KPI.Chat.Contracts.Models.Enums;
using NTUU.KPI.Chat.Contracts.Models.Identifiers;
using NTUU.KPI.Chat.Contracts.Models.ValueTypes;
using NTUU.KPI.Chat.Contracts.Observers;
using NTUU.KPI.Chat.Server.Application.Interfaces;

namespace NTUU.KPI.Chat.Server.Host.Hubs;

/// <summary>
/// SignalR hub for real-time chat communication.
/// Acts as a bridge between web clients and Orleans grains.
/// </summary>
public sealed class ChatHub(
    IUserService userService,
    IChatService chatService,
    IGrainFactory grainFactory) : Hub
{
    /// <summary>
    /// Called when a client connects to the hub.
    /// Registers the observer and delivers any pending offline messages.
    /// </summary>
    public override async Task OnConnectedAsync()
    {
        var userId = GetUserId();
        if (userId is null)
        {
            Context.Abort();
            return;
        }

        var observer = new SignalRChatObserver(Clients.Caller);
        var observerRef = grainFactory.CreateObjectReference<IChatObserver>(observer);

        await userService.ConnectAsync(userId.Value, observerRef, Context.ConnectionId);

        // Register (or refresh) the user in the global people-picker registry.
        // We prefer the display name passed as a query parameter so the registry
        // is correct immediately — before the client fires SetDisplayName.
        var displayName = Context.GetHttpContext()?.Request.Query["displayName"].ToString();
        var registryName = string.IsNullOrWhiteSpace(displayName) ? userId.Value.Value : displayName;
        var registry = grainFactory.GetGrain<IUserRegistryGrain>("registry");
        await registry.UpsertAsync(new UserEntry(userId.Value.Value, registryName));

        // Also persist the display name to the profile grain if provided.
        if (!string.IsNullOrWhiteSpace(displayName))
            await userService.SetNameAsync(userId.Value, displayName);

        var pending = await userService.GetPendingMessagesAsync(userId.Value);

        if (pending.Count > 0)
        {
            foreach (var msg in pending)
                await Clients.Caller.SendAsync("MessageReceived", msg);

            await userService.ClearPendingMessagesAsync(userId.Value);
        }

        await base.OnConnectedAsync();
    }

    /// <summary>
    /// Called when a client disconnects from the hub.
    /// </summary>
    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var userId = GetUserId();
        if (userId is not null)
            await userService.DisconnectAsync(userId.Value, Context.ConnectionId);

        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>
    /// Sends a text message to a chat room.
    /// </summary>
    public async Task SendMessage(string chatId, string content)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        await chatService.SendTextMessageAsync(chatIdParsed, userId.Value, content);
    }

    /// <summary>
    /// Sends a typing indicator to a chat room.
    /// </summary>
    public async Task SendTyping(string chatId)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        var members = await chatService.GetMembersAsync(chatIdParsed);

        // Notify all online members except sender
        var notifyTasks = members
            .Where(m => m != userId.Value)
            .Select(async memberId =>
            {
                var connGrain = grainFactory.GetGrain<IUserConnectionGrain>(memberId.Value);
                if (await connGrain.IsOnlineAsync())
                {
                    await connGrain.NotifyTypingAsync(chatIdParsed, userId.Value);
                }
            });

        await Task.WhenAll(notifyTasks);
    }

    /// <summary>
    /// Creates a new chat room.
    /// </summary>
    public async Task<ChatRoom> CreateRoom(string name, ChatType type)
    {
        var userId = GetUserId();
        if (userId is null) throw new HubException("User not authenticated");

        return await chatService.CreateRoomAsync(name, type, userId.Value);
    }

    /// <summary>
    /// Joins a chat room.
    /// </summary>
    public async Task JoinRoom(string chatId)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        await chatService.AddMemberAsync(chatIdParsed, userId.Value);
    }

    /// <summary>
    /// Leaves a chat room.
    /// </summary>
    public async Task LeaveRoom(string chatId)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        await chatService.RemoveMemberAsync(chatIdParsed, userId.Value);
    }

    /// <summary>
    /// Gets chat room message history.
    /// </summary>
    public async Task<IReadOnlyList<ChatMessage>> GetHistory(string chatId, int count = 50)
    {
        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        return await chatService.GetHistoryAsync(chatIdParsed, count);
    }

    /// <summary>
    /// Records heartbeat for connection health.
    /// </summary>
    public async Task Heartbeat()
    {
        var userId = GetUserId();
        if (userId is null) return;

        await userService.HeartbeatAsync(userId.Value, Context.ConnectionId);
    }

    /// <summary>
    /// Sends a file to a chat room.
    /// </summary>
    public async Task SendFile(string chatId, FileAttachment attachment)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        await chatService.SendFileMessageAsync(chatIdParsed, userId.Value, attachment);
    }

    /// <summary>
    /// Sends a link to a chat room.
    /// </summary>
    public async Task SendLink(string chatId, LinkInfo link)
    {
        var userId = GetUserId();
        if (userId is null) return;

        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        await chatService.SendLinkMessageAsync(chatIdParsed, userId.Value, link);
    }

    /// <summary>
    /// Gets chat room information.
    /// </summary>
    public async Task<ChatRoom> GetRoomInfo(string chatId)
    {
        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        return await chatService.GetRoomAsync(chatIdParsed);
    }

    /// <summary>
    /// Gets all chat room members.
    /// </summary>
    public async Task<UserId[]> GetMembers(string chatId)
    {
        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        return await chatService.GetMembersAsync(chatIdParsed);
    }

    /// <summary>
    /// Gets online chat room members.
    /// </summary>
    public async Task<UserId[]> GetOnlineMembers(string chatId)
    {
        var chatIdParsed = new ChatId(Guid.Parse(chatId));
        return await chatService.GetOnlineMembersAsync(chatIdParsed);
    }

    /// <summary>
    /// Gets all chat rooms the current user is a member of.
    /// Used on connect to restore the room list after a page refresh.
    /// </summary>
    public async Task<ChatRoom[]> GetMyRooms()
    {
        var userId = GetUserId();
        if (userId is null) return [];

        var chatIds = await userService.GetUserChatRoomsAsync(userId.Value);
        if (chatIds.Length == 0) return [];

        var tasks = chatIds.Select(id => chatService.GetRoomAsync(id));
        return await Task.WhenAll(tasks);
    }

    /// <summary>
    /// Sets the display name of the currently connected user.
    /// </summary>
    public async Task SetDisplayName(string name)
    {
        var userId = GetUserId();
        if (userId is null) return;

        await userService.SetNameAsync(userId.Value, name);
    }

    /// <summary>
    /// Returns the display name for the given user id (falls back to the id itself).
    /// </summary>
    public async Task<string> GetUserName(string userId)
    {
        if (string.IsNullOrWhiteSpace(userId)) return string.Empty;

        try
        {
            var profile = await userService.GetProfileAsync(new UserId(userId));
            return string.IsNullOrWhiteSpace(profile.Name) ? userId : profile.Name;
        }
        catch
        {
            return userId;
        }
    }

    /// <summary>
    /// Returns all registered users from the global directory.
    /// Used by the client's people-picker to start a direct chat.
    /// </summary>
    public async Task<UserEntry[]> GetUsers()
    {
        var registry = grainFactory.GetGrain<IUserRegistryGrain>("registry");
        return await registry.GetAllAsync();
    }

    /// <summary>
    /// Creates or retrieves an existing Direct chat between the caller and <paramref name="otherUserId"/>.
    /// Notifies the other user via their observer so the room appears immediately without page refresh.
    /// </summary>
    public async Task<ChatRoom> CreateDirectRoom(string otherUserId)
    {
        var userId = GetUserId();
        if (userId is null) throw new HubException("User not authenticated");

        var otherUserIdParsed = new UserId(otherUserId);

        // Search both participants' room lists for an existing Direct room.
        // Checking both sides makes this resilient to partial state (e.g. one side
        // lost their list after a server restart with in-memory storage).
        var myRoomIds    = await userService.GetUserChatRoomsAsync(userId.Value);
        var otherRoomIds = await userService.GetUserChatRoomsAsync(otherUserIdParsed);

        // Intersect: rooms that both users are members of
        var commonIds = myRoomIds.Intersect(otherRoomIds);
        foreach (var chatId in commonIds)
        {
            var room = await chatService.GetRoomAsync(chatId);
            if (room.Type == ChatType.Direct)
                return room;
        }

        // No existing room — create new and add both members.
        var newRoom = await chatService.CreateRoomAsync("Direct", ChatType.Direct, userId.Value);
        await chatService.AddMemberAsync(newRoom.Id, otherUserIdParsed);

        var finalRoom = await chatService.GetRoomAsync(newRoom.Id);
        await NotifyUserJoinedAsync(otherUserIdParsed, finalRoom);

        return finalRoom;
    }

    /// <summary>
    /// Adds a member to an existing group or broadcast room and notifies them in real time.
    /// Only the room owner can add members to a broadcast channel.
    /// </summary>
    public async Task AddMember(string chatId, string targetUserId)
    {
        var userId = GetUserId();
        if (userId is null) throw new HubException("User not authenticated");

        var chatIdParsed  = new ChatId(Guid.Parse(chatId));
        var targetParsed  = new UserId(targetUserId);

        var room = await chatService.GetRoomAsync(chatIdParsed);

        // Broadcast channels: only owner can add members.
        if (room.Type == ChatType.Broadcast && room.OwnerId != userId.Value)
            throw new HubException("Only the channel owner can add members.");

        // Direct chats are always exactly 2 people — no adding.
        if (room.Type == ChatType.Direct)
            throw new HubException("Cannot add members to a direct chat.");

        await chatService.AddMemberAsync(chatIdParsed, targetParsed);

        var updatedRoom = await chatService.GetRoomAsync(chatIdParsed);

        // Notify the new member so the room appears in their sidebar.
        await NotifyUserJoinedAsync(targetParsed, updatedRoom);

        // Notify existing members that the room roster changed.
        var existingMembers = updatedRoom.MemberIds.Where(m => m != targetParsed);
        foreach (var memberId in existingMembers)
        {
            var connGrain = grainFactory.GetGrain<IUserConnectionGrain>(memberId.Value);
            if (await connGrain.IsOnlineAsync())
                await connGrain.NotifyRoomUpdatedAsync(chatIdParsed);
        }
    }

    /// <summary>
    /// Pushes an OnJoinedChatRoom notification to a user if they are currently online.
    /// </summary>
    private async Task NotifyUserJoinedAsync(UserId userId, ChatRoom room)
    {
        var connGrain = grainFactory.GetGrain<IUserConnectionGrain>(userId.Value);
        if (await connGrain.IsOnlineAsync())
            await connGrain.NotifyJoinedRoomAsync(room);
    }

    private UserId? GetUserId()
    {
        var userIdString = Context.GetHttpContext()?.Request.Query["userId"].ToString();
        return string.IsNullOrWhiteSpace(userIdString) ? null : new UserId(userIdString);
    }
}
